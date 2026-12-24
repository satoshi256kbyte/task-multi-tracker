// GitLab(docs/外部API.md「GitLab」)。認証は PRIVATE-TOKEN ヘッダー。
import type { ResolvedSource } from "../config/settings";
import { normalizePullStatus, normalizeTask } from "../core/normalize";
import type { Task } from "../core/types";
import { collectPages, PAGE_LIMIT, requestJson, type HttpContext } from "./http";
import { expectArray, isRecord, restResume, text, textAt } from "./json";
import type { FetchOptions, FetchResult } from "./types";

const PER_PAGE = 100;

type Stream = "issues" | "merge_requests";

function toTask(raw: unknown, source: ResolvedSource, stream: Stream): Task | null {
  if (!isRecord(raw)) return null;
  const iid = raw["iid"];
  const title = text(raw["title"]);
  const state = text(raw["state"]);
  const url = text(raw["web_url"]);
  const updatedAt = text(raw["updated_at"]);
  if (typeof iid !== "number" || title === null || state === null) return null;
  if (url === null || updatedAt === null) return null;
  const base = `gitlab:${source.host}${new URL(source.url).pathname}`;
  if (stream === "merge_requests") {
    // 課題と番号の並びが別なので、id は `!` で見分ける。下書きは API の項目だけで見る(FR-005)
    const { status, closed } = normalizePullStatus({
      state,
      merged: false,
      draft: raw["draft"] === true,
    });
    return normalizeTask({
      id: `${base}!${String(iid)}`,
      kind: "merge_request",
      service: "gitlab",
      title,
      status,
      closed,
      assignee: textAt(raw, "assignee", "username"),
      start: null,
      due: null,
      url,
      updatedAt,
    });
  }
  return normalizeTask({
    id: `${base}#${String(iid)}`,
    kind: "issue",
    service: "gitlab",
    title,
    status: state,
    closed: state === "closed",
    assignee: textAt(raw, "assignee", "username"),
    start: null,
    due: text(raw["due_date"]),
    url,
    updatedAt,
  });
}

export async function fetchGitlab(
  source: ResolvedSource,
  token: string,
  options: FetchOptions,
): Promise<FetchResult> {
  const { protocol, pathname } = new URL(source.url);
  const base = `${protocol}//${source.host}/api/v4`;
  const ctx: HttpContext = {
    allowedHost: source.host,
    sourceLabel: source.label,
    headers: { "PRIVATE-TOKEN": token },
  };
  const projectId = encodeURIComponent(pathname.replace(/^\/+/, ""));

  const fetchStream = (stream: Stream, resume: string | null, maxPages: number) =>
    collectPages<Task>(
      async (position) => {
        const page = position === null ? 1 : Number(position);
        const query = new URLSearchParams({
          scope: "all",
          per_page: String(PER_PAGE),
          page: String(page),
        });
        if (stream === "merge_requests") {
          query.delete("scope");
          query.set("state", "all");
        }
        if (options.refetch !== undefined) {
          query.set("order_by", "created_at");
          query.set("sort", "asc");
        } else if (options.since !== null) {
          query.set("updated_after", options.since);
        }
        const { json } = await requestJson(
          ctx,
          `${base}/projects/${projectId}/${stream}?${query.toString()}`,
        );
        const raw = expectArray(json, source.label);
        const items = raw.flatMap((r) => toTask(r, source, stream) ?? []);
        return { items, next: raw.length < PER_PAGE ? null : String(page + 1) };
      },
      resume,
      maxPages,
    );

  // 課題を取り終えてから、マージリクエストを取る。ページの上限は2つを合わせて数える(FR-006)
  // 全部取り直しの続きは、止まったページから。マージリクエストの途中なら、課題は取らない
  const back = (next: string | null): string | null =>
    options.refetch !== undefined && next !== null ? String(Number(next) - 1) : next;
  const start = restResume(options.refetch?.resume);
  let budget = PAGE_LIMIT;
  const tasks: Task[] = [];
  let mrStart: string | null = null;
  if (options.refetch?.stream === "merge_requests") {
    mrStart = start;
  } else {
    const issues = await fetchStream("issues", start, PAGE_LIMIT);
    if (!issues.complete) {
      return { tasks: issues.items, complete: false, next: back(issues.next), stream: "issues" };
    }
    tasks.push(...issues.items);
    budget -= issues.pages;
    if (budget <= 0) {
      // 課題で上限に届いた。続きは、マージリクエストの最初のページから
      const next =
        options.refetch !== undefined ? "1" : String(Number(start ?? "1") + issues.pages);
      return { tasks, complete: false, next, stream: "merge_requests" };
    }
  }
  const merges = await fetchStream("merge_requests", mrStart, budget);
  return {
    tasks: [...tasks, ...merges.items],
    complete: merges.complete,
    next: merges.complete ? null : back(merges.next),
    stream: "merge_requests",
  };
}
