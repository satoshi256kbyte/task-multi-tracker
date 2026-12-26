// GitHub のリポジトリの課題(docs/外部API.md「GitHub」)。
import type { ResolvedSource } from "../config/settings";
import { normalizePullStatus, normalizeTask } from "../core/normalize";
import { extractRefs, withRefs } from "../core/refs";
import type { Task } from "../core/types";
import {
  collectPages,
  exhaustedOf,
  PAGE_LIMIT,
  requestJson,
  type CallMeter,
  type HttpContext,
} from "./http";
import { addRefs, expectArray, isRecord, restResume, text, textAt } from "./json";
import type { CommentResult, FetchOptions, FetchResult } from "./types";

const PER_PAGE = 100;

/** REST の呼び先。github.com は api.github.com、それ以外は /api/v3 */
export function githubRestBase(source: Pick<ResolvedSource, "host" | "url">): string {
  const { protocol } = new URL(source.url);
  return source.host === "github.com"
    ? "https://api.github.com"
    : `${protocol}//${source.host}/api/v3`;
}

/** GraphQL の呼び先。github.com は api.github.com、それ以外は /api/graphql */
export function githubGraphqlEndpoint(source: Pick<ResolvedSource, "host" | "url">): string {
  const { protocol } = new URL(source.url);
  return source.host === "github.com"
    ? "https://api.github.com/graphql"
    : `${protocol}//${source.host}/api/graphql`;
}

export function githubHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
    Accept: "application/vnd.github+json",
  };
}

function nextLink(header: string | null): string | null {
  if (header === null) return null;
  for (const part of header.split(",")) {
    const match = /<([^>]+)>\s*;\s*rel="next"/.exec(part);
    if (match?.[1] !== undefined) return match[1];
  }
  return null;
}

function toTask(raw: unknown, source: ResolvedSource): Task | null {
  if (!isRecord(raw)) return null;
  const number = raw["number"];
  const title = text(raw["title"]);
  const state = text(raw["state"]);
  const url = text(raw["html_url"]);
  const updatedAt = text(raw["updated_at"]);
  if (typeof number !== "number" || title === null || state === null) return null;
  if (url === null || updatedAt === null) return null;
  const id = `github:${source.host}${new URL(source.url).pathname}#${String(number)}`;
  // 課題の API は、プルリクエストも `pull_request` 付きで返す。呼び出しは増やさない(FR-003)
  const pull = raw["pull_request"];
  const { status, closed } = isRecord(pull)
    ? normalizePullStatus({
        state,
        merged: typeof pull["merged_at"] === "string",
        draft: raw["draft"] === true,
      })
    : { status: state, closed: state === "closed" };
  const task = normalizeTask({
    id,
    kind: isRecord(pull) ? "pull_request" : "issue",
    service: "github",
    title,
    status,
    closed,
    assignee: textAt(raw, "assignee", "login"),
    start: null,
    due: textAt(raw, "milestone", "due_on"),
    closedAt: text(raw["closed_at"]),
    url,
    updatedAt,
  });
  return withRefs(task, `${title}\n${text(raw["body"]) ?? ""}`);
}

export async function fetchGithub(
  source: ResolvedSource,
  token: string,
  options: FetchOptions,
): Promise<FetchResult> {
  const base = githubRestBase(source);
  const ctx: HttpContext = {
    allowedHost: new URL(base).host,
    sourceLabel: source.label,
    headers: githubHeaders(token),
    service: "github",
    meter: options.meter,
  };
  const issues = `${base}/repos${new URL(source.url).pathname}/issues`;
  const refetch = options.refetch;

  if (refetch !== undefined) {
    // 全部取り直しは、続きの位置をページの番号で持つ。止まったページの1つ前から続ける
    const pageUrl = (page: number): string => {
      const query = new URLSearchParams({
        state: "all",
        per_page: String(PER_PAGE),
        sort: "created",
        direction: "asc",
        page: String(page),
      });
      return `${issues}?${query.toString()}`;
    };
    const pages = await collectPages<Task>(
      async (position) => {
        const page = position === null ? 1 : Number(position);
        const { json, headers } = await requestJson(ctx, pageUrl(page));
        const items = expectArray(json, source.label).flatMap((r) => toTask(r, source) ?? []);
        return { items, next: nextLink(headers.get("link")) === null ? null : String(page + 1) };
      },
      restResume(refetch.resume),
      PAGE_LIMIT,
      exhaustedOf(ctx),
    );
    const next = pages.next === null ? null : String(Number(pages.next) - 1);
    return { tasks: pages.items, complete: pages.complete, next };
  }

  const query = new URLSearchParams({ state: "all", per_page: String(PER_PAGE), page: "1" });
  if (options.since !== null) query.set("since", options.since);
  const first = `${issues}?${query.toString()}`;

  const pages = await collectPages<Task>(
    async (position) => {
      const { json, headers } = await requestJson(ctx, position ?? first);
      const items = expectArray(json, source.label).flatMap((r) => toTask(r, source) ?? []);
      return { items, next: nextLink(headers.get("link")) };
    },
    null,
    PAGE_LIMIT,
    exhaustedOf(ctx),
  );
  return { tasks: pages.items, complete: pages.complete, next: pages.next };
}

/**
 * リポジトリの課題と PR のコメントを、まとめて読む(docs/外部API.md「本文とコメント」)。
 * どのタスクのコメントかは `issue_url` の番号で決める。続きの位置は最後に読んだコメントの `updated_at`
 */
export async function fetchGithubComments(
  source: ResolvedSource,
  token: string,
  since: string | null,
  meter?: CallMeter,
): Promise<CommentResult> {
  const base = githubRestBase(source);
  const ctx: HttpContext = {
    allowedHost: new URL(base).host,
    sourceLabel: source.label,
    headers: githubHeaders(token),
    service: "github",
    meter,
  };
  // 残りが 0 なら、始めずに途中として返す(FR-004)
  if (exhaustedOf(ctx)()) return { refs: new Map(), next: since, status: "partial" };
  const query = new URLSearchParams({
    sort: "updated",
    direction: "asc",
    per_page: String(PER_PAGE),
  });
  if (since !== null) query.set("since", since);
  const first = `${base}/repos${new URL(source.url).pathname}/issues/comments?${query.toString()}`;
  const idBase = `github:${source.host}${new URL(source.url).pathname}`;
  const refs = new Map<string, string[]>();
  let last = since;

  const pages = await collectPages<never>(
    async (position) => {
      const { json, headers } = await requestJson(ctx, position ?? first, { kind: "comments" });
      for (const item of expectArray(json, source.label)) {
        if (!isRecord(item)) continue;
        const updatedAt = text(item["updated_at"]);
        if (updatedAt !== null) last = updatedAt;
        const number = /\/(\d+)$/.exec(text(item["issue_url"]) ?? "")?.[1];
        const body = text(item["body"]);
        if (number === undefined || body === null) continue;
        const id = `${idBase}#${number}`;
        // 文はここで参照に変えて捨てる(R-04)
        addRefs(refs, id, extractRefs(body, id));
      }
      return { items: [], next: nextLink(headers.get("link")) };
    },
    null,
    PAGE_LIMIT,
    exhaustedOf(ctx),
  );
  return { refs, next: last, status: pages.complete ? "done" : "partial" };
}
