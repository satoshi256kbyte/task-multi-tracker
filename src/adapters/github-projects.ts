// GitHub Projects(docs/外部API.md「GitHub Projects の URL のとき」)。GraphQL の query だけを送る(constitution II)。
import type { ResolvedSource } from "../config/settings";
import { createSourceError, SourceFailure } from "../core/errors";
import { normalizePullStatus, normalizeTask } from "../core/normalize";
import { withRefs } from "../core/refs";
import type { PullRequestState, Task } from "../core/types";
import { githubGraphqlEndpoint, githubHeaders } from "./github";
import { collectPages, exhaustedOf, PAGE_LIMIT, requestJson, type HttpContext } from "./http";
import { invalidResponse, isRecord, text, textAt } from "./json";
import { GITHUB_REVIEW_FIELDS, toGithubReview } from "./review-github";
import type { FetchOptions, FetchResult } from "./types";

const PER_PAGE = 100;
const DEFAULT_START_FIELD = "Start date";
const DEFAULT_DUE_FIELD = "Target date";
const PROJECT_PATH = /^\/(orgs|users)\/([^/]+)\/projects\/(\d+)$/;

/** GitHub の取得元が、リポジトリではなく Projects の URL か */
export function isGithubProjects(source: Pick<ResolvedSource, "url">): boolean {
  return PROJECT_PATH.test(new URL(source.url).pathname);
}

function query(root: "organization" | "user"): string {
  return `query($login: String!, $number: Int!, $cursor: String, $start: String!, $due: String!) {
  ${root}(login: $login) {
    projectV2(number: $number) {
      items(first: ${String(PER_PAGE)}, after: $cursor) {
        pageInfo { hasNextPage endCursor }
        nodes {
          content {
            __typename
            ... on Issue {
              number title body state closedAt url updatedAt
              assignees(first: 1) { nodes { login } }
              repository { nameWithOwner }
            }
            ... on PullRequest {
              number title body state isDraft url updatedAt
              ${GITHUB_REVIEW_FIELDS}
              assignees(first: 1) { nodes { login } }
              repository { nameWithOwner }
            }
          }
          startV: fieldValueByName(name: $start) { ... on ProjectV2ItemFieldDateValue { date } }
          dueV: fieldValueByName(name: $due) { ... on ProjectV2ItemFieldDateValue { date } }
        }
      }
    }
  }
}`;
}

function toTask(raw: unknown, host: string): Task | null {
  if (!isRecord(raw) || !isRecord(raw["content"])) return null;
  const content = raw["content"];
  const typename = content["__typename"];
  // 下書き(DraftIssue)は除く
  if (typename !== "Issue" && typename !== "PullRequest") return null;
  const isPull = typename === "PullRequest";
  const number = content["number"];
  const title = text(content["title"]);
  const state = text(content["state"]);
  const url = text(content["url"]);
  const updatedAt = text(content["updatedAt"]);
  const repo = textAt(content, "repository", "nameWithOwner");
  if (typeof number !== "number" || title === null || state === null) return null;
  if (url === null || updatedAt === null || repo === null) return null;
  const assignees = isRecord(content["assignees"]) ? content["assignees"]["nodes"] : undefined;
  // プルリクエストは日付を使わず、状態はリポジトリの取得元と同じ値に写す(FR-004、FR-005)
  const { status, closed } = isPull
    ? normalizePullStatus({ state, merged: false, draft: content["isDraft"] === true })
    : { status: state.toLowerCase(), closed: state === "CLOSED" };
  const task = normalizeTask({
    id: `github:${host}/${repo}#${String(number)}`,
    kind: isPull ? "pull_request" : "issue",
    service: "github",
    title,
    status,
    closed,
    assignee: Array.isArray(assignees) ? textAt(assignees[0], "login") : null,
    start: textAt(raw, "startV", "date"),
    due: textAt(raw, "dueV", "date"),
    closedAt: text(content["closedAt"]),
    url,
    updatedAt,
  });
  return withRefs(task, `${title}\n${text(content["body"]) ?? ""}`);
}

export async function fetchGithubProjects(
  source: ResolvedSource,
  token: string,
  options: FetchOptions,
): Promise<FetchResult> {
  // Projects には差分の取り方がないので、前回の時刻は使わず、毎回全部を取る。全部取り直しの続きは、覚えた endCursor から
  const match = PROJECT_PATH.exec(new URL(source.url).pathname);
  if (match === null) throw invalidResponse(source.label);
  const [, kind, login, number] = match;
  const root = kind === "orgs" ? "organization" : "user";
  const endpoint = githubGraphqlEndpoint(source);
  const ctx: HttpContext = {
    allowedHost: new URL(endpoint).host,
    sourceLabel: source.label,
    headers: githubHeaders(token),
    service: "github",
    meter: options.meter,
  };

  // 開いている PR の状態は、items の取得と一緒に読む。呼び出しは増えない(FR-009)
  const states = new Map<string, PullRequestState>();
  const pages = await collectPages<Task>(
    async (position) => {
      const body = JSON.stringify({
        query: query(root),
        variables: {
          login,
          number: Number(number),
          cursor: position,
          start: source.startField ?? DEFAULT_START_FIELD,
          due: source.dueField ?? DEFAULT_DUE_FIELD,
        },
      });
      const { json } = await requestJson(ctx, endpoint, { method: "POST", body });
      const data = isRecord(json) ? json["data"] : undefined;
      if (!isRecord(data)) throw invalidResponse(source.label);
      const owner = data[root];
      if (owner === null) throw new SourceFailure(createSourceError("notFound", source.label));
      const project = isRecord(owner) ? owner["projectV2"] : undefined;
      if (project === null) throw new SourceFailure(createSourceError("notFound", source.label));
      const items = isRecord(project) ? project["items"] : undefined;
      if (!isRecord(items) || !Array.isArray(items["nodes"]) || !isRecord(items["pageInfo"])) {
        throw invalidResponse(source.label);
      }
      const nodes = items["nodes"] as unknown[];
      const { hasNextPage, endCursor } = items["pageInfo"];
      return {
        items: nodes.flatMap((n) => {
          const task = toTask(n, source.host);
          const review =
            task?.kind === "pull_request"
              ? toGithubReview(isRecord(n) ? n["content"] : null)
              : null;
          if (task !== null && review !== null) states.set(task.id, review);
          return task ?? [];
        }),
        next: hasNextPage === true && typeof endCursor === "string" ? endCursor : null,
      };
    },
    options.refetch?.resume ?? null,
    PAGE_LIMIT,
    exhaustedOf(ctx),
  );
  // 取りきれなかったとき、全部取り直しの途中のときは、今回読んでいない PR の前の値を残す
  const keepMissing = !pages.complete || options.refetch !== undefined;
  return {
    tasks: pages.items,
    complete: pages.complete,
    next: pages.next,
    reviews: { states, failed: !pages.complete, keepMissing },
  };
}
