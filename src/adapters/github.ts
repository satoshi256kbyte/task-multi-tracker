// GitHub のリポジトリの課題(docs/外部API.md「GitHub」)。
import type { ResolvedSource } from "../config/settings";
import { normalizeTask } from "../core/normalize";
import type { Task } from "../core/types";
import { collectPages, requestJson, type HttpContext } from "./http";
import { expectArray, isRecord, restResume, text, textAt } from "./json";
import type { FetchOptions, FetchResult } from "./types";

const PER_PAGE = 100;

/** REST の呼び先。github.com は api.github.com、それ以外は /api/v3 */
export function githubRestBase(source: Pick<ResolvedSource, "host" | "url">): string {
  const { protocol } = new URL(source.url);
  return source.host === "github.com"
    ? "https://api.github.com"
    : `${protocol}//${source.host}/api/v3`;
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
  if (!isRecord(raw) || "pull_request" in raw) return null;
  const number = raw["number"];
  const title = text(raw["title"]);
  const state = text(raw["state"]);
  const url = text(raw["html_url"]);
  const updatedAt = text(raw["updated_at"]);
  if (typeof number !== "number" || title === null || state === null) return null;
  if (url === null || updatedAt === null) return null;
  return normalizeTask({
    id: `github:${source.host}${new URL(source.url).pathname}#${String(number)}`,
    service: "github",
    title,
    status: state,
    closed: state === "closed",
    assignee: textAt(raw, "assignee", "login"),
    start: null,
    due: textAt(raw, "milestone", "due_on"),
    url,
    updatedAt,
  });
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
    const pages = await collectPages<Task>(async (position) => {
      const page = position === null ? 1 : Number(position);
      const { json, headers } = await requestJson(ctx, pageUrl(page));
      const items = expectArray(json, source.label).flatMap((r) => toTask(r, source) ?? []);
      return { items, next: nextLink(headers.get("link")) === null ? null : String(page + 1) };
    }, restResume(refetch.resume));
    const next = pages.next === null ? null : String(Number(pages.next) - 1);
    return { tasks: pages.items, complete: pages.complete, next };
  }

  const query = new URLSearchParams({ state: "all", per_page: String(PER_PAGE), page: "1" });
  if (options.since !== null) query.set("since", options.since);
  const first = `${issues}?${query.toString()}`;

  const pages = await collectPages<Task>(async (position) => {
    const { json, headers } = await requestJson(ctx, position ?? first);
    const items = expectArray(json, source.label).flatMap((r) => toTask(r, source) ?? []);
    return { items, next: nextLink(headers.get("link")) };
  }, null);
  return { tasks: pages.items, complete: pages.complete, next: pages.next };
}
