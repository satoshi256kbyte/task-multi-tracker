// GitLab(docs/外部API.md「GitLab」)。認証は PRIVATE-TOKEN ヘッダー。
import type { ResolvedSource } from "../config/settings";
import { createSourceError, SourceFailure } from "../core/errors";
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
import { addRefs, expectArray, invalidResponse, isRecord, restResume, text, textAt } from "./json";
import type { CommentResult, FetchOptions, FetchResult } from "./types";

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
  const description = text(raw["description"]) ?? "";
  if (stream === "merge_requests") {
    // 課題と番号の並びが別なので、id は `!` で見分ける。下書きは API の項目だけで見る(FR-005)
    const { status, closed } = normalizePullStatus({
      state,
      merged: false,
      draft: raw["draft"] === true,
    });
    const task = normalizeTask({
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
    // マージリクエストは、ブランチ名からも参照を取る(FR-001)
    const branch = text(raw["source_branch"]) ?? "";
    return withRefs(task, `${title}\n${branch}\n${description}`);
  }
  const task = normalizeTask({
    id: `${base}#${String(iid)}`,
    kind: "issue",
    service: "gitlab",
    title,
    status: state,
    closed: state === "closed",
    assignee: textAt(raw, "assignee", "username"),
    start: null,
    due: text(raw["due_date"]),
    closedAt: text(raw["closed_at"]),
    url,
    updatedAt,
  });
  return withRefs(task, `${title}\n${description}`);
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
    service: "gitlab",
    meter: options.meter,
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
      exhaustedOf(ctx),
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
    if (budget <= 0 || exhaustedOf(ctx)()) {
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

/** 1回の問い合わせで読む課題かマージリクエストの数と、1件あたりのメモの数(docs/外部API.md「本文とコメント」) */
const COMMENT_ITEMS = 20;
const COMMENT_NOTES = 100;

const COMMENT_QUERY = (field: Stream): string => `query($path: ID!, $since: Time, $after: String) {
  project(fullPath: $path) {
    ${field === "issues" ? "issues" : "mergeRequests"}(sort: UPDATED_ASC, updatedAfter: $since, first: ${String(COMMENT_ITEMS)}, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes { iid updatedAt notes(first: ${String(COMMENT_NOTES)}) { nodes { body system } } }
    }
  }
}`;

interface CommentStream {
  /** 上限に届かずに読み終えたか */
  complete: boolean;
  /** 読んだ最後の `updatedAt`。何も読まなければ null */
  last: string | null;
  pages: number;
}

function older(a: string, b: string): string {
  return Date.parse(a) <= Date.parse(b) ? a : b;
}

/**
 * 課題とマージリクエストのコメントを、GraphQL でまとめて読む(docs/外部API.md「本文とコメント」)。
 * ページの上限は2つを合わせて数え、課題を先に読む。マージリクエストが読めなくならないよう、
 * 課題は上限より1ページ少なく読んで止まる。止まったときの続きの位置は、止まった側の最後の `updatedAt`
 * (両方なら古い方。R-07)。`system` のメモは読まない
 */
export async function fetchGitlabComments(
  source: ResolvedSource,
  token: string,
  since: string | null,
  meter?: CallMeter,
): Promise<CommentResult> {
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
  const refs = new Map<string, string[]>();
  // 残りが 0 なら、始めずに途中として返す(FR-004)
  if (exhaustedOf(ctx)()) return { refs, next: since, status: "partial" };

  const readStream = async (stream: Stream, maxPages: number): Promise<CommentStream> => {
    const mark = stream === "issues" ? "#" : "!";
    let last: string | null = null;
    const pages = await collectPages<never>(
      async (cursor) => {
        const body = JSON.stringify({
          query: COMMENT_QUERY(stream),
          variables: { path, since, after: cursor },
        });
        const { json } = await requestJson(ctx, endpoint, {
          method: "POST",
          body,
          headers: { "Content-Type": "application/json" },
          kind: "comments",
        });
        const data = isRecord(json) ? json["data"] : undefined;
        const project = isRecord(data) ? data["project"] : undefined;
        if (project === null) throw new SourceFailure(createSourceError("notFound", source.label));
        const connection = isRecord(project)
          ? project[stream === "issues" ? "issues" : "mergeRequests"]
          : undefined;
        if (!isRecord(connection) || !Array.isArray(connection["nodes"])) {
          throw invalidResponse(source.label);
        }
        for (const node of connection["nodes"] as unknown[]) {
          if (!isRecord(node)) continue;
          const updatedAt = text(node["updatedAt"]);
          if (updatedAt !== null) last = updatedAt;
          const iid = text(node["iid"]);
          const notes = isRecord(node["notes"]) ? node["notes"]["nodes"] : undefined;
          if (iid === null || !Array.isArray(notes)) continue;
          const id = `${base}${mark}${iid}`;
          for (const noteNode of notes as unknown[]) {
            if (!isRecord(noteNode) || noteNode["system"] === true) continue;
            const note = text(noteNode["body"]);
            // 文はここで参照に変えて捨てる(R-04)
            if (note !== null) addRefs(refs, id, extractRefs(note, id));
          }
        }
        const info = connection["pageInfo"];
        const end = isRecord(info) && info["hasNextPage"] === true ? text(info["endCursor"]) : null;
        return { items: [], next: end };
      },
      null,
      maxPages,
      exhaustedOf(ctx),
    );
    return { complete: pages.complete, last, pages: pages.pages };
  };

  const issues = await readStream("issues", PAGE_LIMIT - 1);
  // 課題で残りが 0 になったら、マージリクエストは読まない。続きは前回の位置のまま(FR-004)
  if (exhaustedOf(ctx)()) {
    return { refs, next: issues.complete ? since : (issues.last ?? since), status: "partial" };
  }
  const merges = await readStream("merge_requests", PAGE_LIMIT - issues.pages);
  const stopped = [issues, merges].filter((s) => !s.complete).flatMap((s) => s.last ?? []);
  const lasts = [issues, merges].flatMap((s) => s.last ?? []);
  let next: string | null = since;
  if (stopped.length > 0) {
    next = stopped.reduce(older);
  } else if (lasts.length > 0) {
    next = lasts.reduce((a, b) => (Date.parse(a) >= Date.parse(b) ? a : b));
  }
  return { refs, next, status: issues.complete && merges.complete ? "done" : "partial" };
}
