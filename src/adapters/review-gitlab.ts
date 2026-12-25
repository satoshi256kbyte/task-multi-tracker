// GitLab の開いている MR の状態(docs/外部API.md「開いているプルリクエストとマージリクエストの状態」)。
// GraphQL の query だけを送る(constitution II)。失敗は投げずに値で返す(FR-012)。
import type { ResolvedSource } from "../config/settings";
import type { PullRequestState } from "../core/types";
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

const QUERY = `query($path: ID!, $cursor: String) {
  project(fullPath: $path) {
    mergeRequests(state: opened, first: 100, after: $cursor) {
      pageInfo { hasNextPage endCursor }
      nodes {
        iid
        reviewers { nodes { mergeRequestInteraction { reviewState } } }
        approvedBy(first: 1) { nodes { id } }
        headPipeline { status }
        conflicts
      }
    }
  }
}`;

const RUNNING = new Set([
  "CREATED",
  "WAITING_FOR_RESOURCE",
  "PREPARING",
  "WAITING_FOR_CALLBACK",
  "PENDING",
  "RUNNING",
  "SCHEDULED",
]);

/** MergeRequest の1件から状態を作る。形が読めなければ null(`approved` は使わない) */
export function toGitlabReview(node: unknown): PullRequestState | null {
  if (!isRecord(node)) return null;
  const reviewers = isRecord(node["reviewers"]) ? node["reviewers"]["nodes"] : undefined;
  const approvedBy = isRecord(node["approvedBy"]) ? node["approvedBy"]["nodes"] : undefined;
  const conflicts = node["conflicts"];
  if (!Array.isArray(reviewers) || !Array.isArray(approvedBy)) return null;
  if (typeof conflicts !== "boolean") return null;
  const requested = (reviewers as unknown[]).some((r) => {
    const interaction = isRecord(r) ? r["mergeRequestInteraction"] : undefined;
    return isRecord(interaction) && interaction["reviewState"] === "REQUESTED_CHANGES";
  });
  let approval: PullRequestState["approval"] = "none";
  if (requested) approval = "changes_requested";
  else if (approvedBy.length > 0) approval = "approved";
  const status = isRecord(node["headPipeline"]) ? text(node["headPipeline"]["status"]) : null;
  let ci: PullRequestState["ci"] = null;
  if (status === "SUCCESS") ci = "success";
  else if (status === "FAILED") ci = "failure";
  else if (status !== null && RUNNING.has(status)) ci = "running";
  return { approval, ci, conflict: conflicts };
}

/** 開いている MR の状態を、取得元ごとにまとめて読む(20 ページまで) */
export async function fetchGitlabReviews(
  source: ResolvedSource,
  token: string,
  meter?: CallMeter,
): Promise<ReviewResult> {
  const { protocol, pathname } = new URL(source.url);
  const endpoint = `${protocol}//${source.host}/api/graphql`;
  const ctx: HttpContext = {
    allowedHost: source.host,
    sourceLabel: source.label,
    headers: { "PRIVATE-TOKEN": token },
    service: "gitlab",
    meter,
  };
  const path = pathname.replace(/^\/+/, "");
  const base = `gitlab:${source.host}${pathname}`;
  const states = new Map<string, PullRequestState>();
  try {
    const pages = await collectPages<never>(
      async (cursor) => {
        const body = JSON.stringify({ query: QUERY, variables: { path, cursor } });
        const { json } = await requestJson(ctx, endpoint, {
          method: "POST",
          body,
          headers: { "Content-Type": "application/json" },
          kind: "reviews",
        });
        // HTTP 200 でも errors に失敗が入る。文面は使わない(FR-012)
        if (!isRecord(json) || json["errors"] !== undefined) throw new Error("graphql");
        const data = json["data"];
        const project = isRecord(data) ? data["project"] : undefined;
        const connection = isRecord(project) ? project["mergeRequests"] : undefined;
        if (!isRecord(connection) || !Array.isArray(connection["nodes"])) throw new Error("shape");
        for (const node of connection["nodes"] as unknown[]) {
          const review = toGitlabReview(node);
          const iid = isRecord(node) ? text(node["iid"]) : null;
          if (review !== null && iid !== null) states.set(`${base}!${iid}`, review);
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
    return { states: null, failed: true };
  }
}
