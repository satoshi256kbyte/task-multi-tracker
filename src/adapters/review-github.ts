// GitHub の開いている PR の状態(docs/外部API.md「開いているプルリクエストとマージリクエストの状態」)。
// GraphQL の query だけを送る(constitution II)。失敗は投げずに値で返し、課題の取得を壊さない(FR-012)。
import type { ResolvedSource } from "../config/settings";
import type { PullRequestState } from "../core/types";
import { githubGraphqlEndpoint, githubHeaders } from "./github";
import {
  collectPages,
  exhaustedOf,
  PAGE_LIMIT,
  requestJson,
  type CallMeter,
  type HttpContext,
} from "./http";
import { isRecord, text } from "./json";
import type { ReviewResult } from "./types";

/** PullRequest に足す項目。Projects の items でも同じものを使う(呼び出しは増えない) */
export const GITHUB_REVIEW_FIELDS = `latestOpinionatedReviews(first: 100) { nodes { state } }
              commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
              mergeable`;

const QUERY = `query($owner: String!, $name: String!, $cursor: String) {
  repository(owner: $owner, name: $name) {
    pullRequests(states: OPEN, first: 100, after: $cursor) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number
        ${GITHUB_REVIEW_FIELDS}
      }
    }
  }
}`;

const CI_STATES = new Map<string, PullRequestState["ci"]>([
  ["SUCCESS", "success"],
  ["FAILURE", "failure"],
  ["ERROR", "failure"],
  ["PENDING", "running"],
  ["EXPECTED", "running"],
]);

const MERGEABLE = new Map<string, boolean | null>([
  ["CONFLICTING", true],
  ["MERGEABLE", false],
  ["UNKNOWN", null],
]);

/** PullRequest の1件から状態を作る。形が読めなければ null(`reviewDecision` は使わない) */
export function toGithubReview(node: unknown): PullRequestState | null {
  if (!isRecord(node)) return null;
  const reviews = isRecord(node["latestOpinionatedReviews"])
    ? node["latestOpinionatedReviews"]["nodes"]
    : undefined;
  const commits = isRecord(node["commits"]) ? node["commits"]["nodes"] : undefined;
  const mergeable = text(node["mergeable"]);
  if (!Array.isArray(reviews) || !Array.isArray(commits)) return null;
  if (mergeable === null || !MERGEABLE.has(mergeable)) return null;
  const states = (reviews as unknown[]).map((r) => (isRecord(r) ? text(r["state"]) : null));
  let approval: PullRequestState["approval"] = "none";
  if (states.includes("CHANGES_REQUESTED")) approval = "changes_requested";
  else if (states.includes("APPROVED")) approval = "approved";
  const commit = isRecord(commits[0]) ? commits[0]["commit"] : undefined;
  const rollup = isRecord(commit) ? commit["statusCheckRollup"] : undefined;
  const ci = isRecord(rollup) ? (CI_STATES.get(text(rollup["state"]) ?? "") ?? null) : null;
  return { approval, ci, conflict: MERGEABLE.get(mergeable) ?? null };
}

/** リポジトリの開いている PR の状態を、取得元ごとにまとめて読む(20 ページまで) */
export async function fetchGithubReviews(
  source: ResolvedSource,
  token: string,
  meter?: CallMeter,
): Promise<ReviewResult> {
  const endpoint = githubGraphqlEndpoint(source);
  const ctx: HttpContext = {
    allowedHost: new URL(endpoint).host,
    sourceLabel: source.label,
    headers: githubHeaders(token),
    service: "github",
    meter,
  };
  const [owner = "", name = ""] = new URL(source.url).pathname.split("/").filter((s) => s !== "");
  const base = `github:${source.host}${new URL(source.url).pathname}`;
  const states = new Map<string, PullRequestState>();
  try {
    const pages = await collectPages<never>(
      async (cursor) => {
        const body = JSON.stringify({ query: QUERY, variables: { owner, name, cursor } });
        const { json } = await requestJson(ctx, endpoint, {
          method: "POST",
          body,
          kind: "reviews",
        });
        // HTTP 200 でも errors に失敗が入る。文面は使わない(FR-012)
        if (!isRecord(json) || json["errors"] !== undefined) throw new Error("graphql");
        const data = json["data"];
        const repository = isRecord(data) ? data["repository"] : undefined;
        const connection = isRecord(repository) ? repository["pullRequests"] : undefined;
        if (!isRecord(connection) || !Array.isArray(connection["nodes"])) throw new Error("shape");
        for (const node of connection["nodes"] as unknown[]) {
          const review = toGithubReview(node);
          const number = isRecord(node) ? node["number"] : undefined;
          if (review !== null && typeof number === "number") {
            states.set(`${base}#${String(number)}`, review);
          }
        }
        const info = connection["pageInfo"];
        const end = isRecord(info) && info["hasNextPage"] === true ? text(info["endCursor"]) : null;
        return { items: [], next: end };
      },
      null,
      PAGE_LIMIT,
      exhaustedOf(ctx),
    );
    return { states, failed: !pages.complete };
  } catch {
    // 失敗の種類も文も持たない。課題は成功のまま、開いているものは「不明」になる
    return { states: null, failed: true };
  }
}
