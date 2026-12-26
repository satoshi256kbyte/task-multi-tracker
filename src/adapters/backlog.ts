// Backlog(docs/外部API.md「Backlog」)。認証はクエリの apiKey。
import type { ResolvedSource } from "../config/settings";
import { normalizeTask, toDate } from "../core/normalize";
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
import {
  addRefs,
  expectArray,
  invalidResponse,
  isRecord,
  lastSegment,
  restResume,
  text,
  textAt,
} from "./json";
import type { CommentResult, FetchOptions, FetchResult } from "./types";

const PER_PAGE = 100;
/** Backlog の「完了」の状態の id */
const CLOSED_STATUS_ID = 4;

function toTask(raw: unknown, host: string): Task | null {
  if (!isRecord(raw)) return null;
  const key = text(raw["issueKey"]);
  const title = text(raw["summary"]);
  const status = textAt(raw, "status", "name");
  const updatedAt = text(raw["updated"]);
  if (key === null || title === null || status === null || updatedAt === null) return null;
  const statusId = isRecord(raw["status"]) ? raw["status"]["id"] : undefined;
  const id = `backlog:${host}/${key}`;
  const task = normalizeTask({
    id,
    kind: "issue",
    service: "backlog",
    title,
    status,
    closed: statusId === CLOSED_STATUS_ID,
    assignee: textAt(raw, "assignee", "name"),
    start: text(raw["startDate"]),
    due: text(raw["dueDate"]),
    // 課題の応答に完了日の項目がなく、履歴の呼び出しも増やさない(docs/外部API.md)
    closedAt: null,
    url: `https://${host}/view/${key}`,
    updatedAt,
  });
  return withRefs(task, `${title}\n${text(raw["description"]) ?? ""}`);
}

export async function fetchBacklog(
  source: ResolvedSource,
  token: string,
  options: FetchOptions,
): Promise<FetchResult> {
  const { protocol } = new URL(source.url);
  const base = `${protocol}//${source.host}/api/v2`;
  const ctx: HttpContext = {
    allowedHost: source.host,
    sourceLabel: source.label,
    headers: {},
    service: "backlog",
    meter: options.meter,
  };

  const projectKey = lastSegment(new URL(source.url).pathname);
  const projectQuery = new URLSearchParams({ apiKey: token });
  const project = await requestJson(
    ctx,
    `${base}/projects/${encodeURIComponent(projectKey)}?${projectQuery.toString()}`,
  );
  const projectId = isRecord(project.json) ? project.json["id"] : undefined;
  if (typeof projectId !== "number") throw invalidResponse(source.label);

  const refetch = options.refetch;
  const since = refetch === undefined ? toDate(options.since) : null;
  const pages = await collectPages<Task>(
    async (position) => {
      // 続きの位置はページの番号(1 から)。Backlog の API は offset なので、呼ぶときに直す(docs/データ構造.md)
      const page = position === null ? 1 : Number(position);
      const offset = (page - 1) * PER_PAGE;
      const query = new URLSearchParams({
        "projectId[]": String(projectId),
        count: String(PER_PAGE),
        offset: String(offset),
        sort: refetch === undefined ? "updated" : "created",
        order: refetch === undefined ? "desc" : "asc",
        apiKey: token,
      });
      if (since !== null) query.set("updatedSince", since);
      const { json } = await requestJson(ctx, `${base}/issues?${query.toString()}`);
      const raw = expectArray(json, source.label);
      const items = raw.flatMap((r) => toTask(r, source.host) ?? []);
      return { items, next: raw.length < PER_PAGE ? null : String(page + 1) };
    },
    restResume(refetch?.resume),
    PAGE_LIMIT,
    exhaustedOf(ctx),
  );
  // 全部取り直しの続きは、止まったページの1つ前から。回の間に課題が消えても取りこぼさない
  const next =
    refetch !== undefined && pages.next !== null ? String(Number(pages.next) - 1) : pages.next;
  return { tasks: pages.items, complete: pages.complete, next };
}

/** 「課題にコメント」の活動の種類(docs/外部API.md) */
const COMMENT_ACTIVITY_TYPE = "3";

/**
 * 課題へのコメントの活動を、取得元の単位でまとめて読む(docs/外部API.md「本文とコメント」)。
 * 続きの位置は最後に読んだ活動の ID。`minId` は公式に「最小ID」とだけあり、含むかは決まらないので、
 * 含んでも同じ結果になるよう、読み直しても無害な統合にしてある(research.md R-03)
 */
export async function fetchBacklogComments(
  source: ResolvedSource,
  token: string,
  since: string | null,
  meter?: CallMeter,
): Promise<CommentResult> {
  const { protocol } = new URL(source.url);
  const base = `${protocol}//${source.host}/api/v2`;
  const ctx: HttpContext = {
    allowedHost: source.host,
    sourceLabel: source.label,
    headers: {},
    service: "backlog",
    meter,
  };
  const projectKey = lastSegment(new URL(source.url).pathname);
  const refs = new Map<string, string[]>();
  let last = since;
  // 残りが 0 なら、始めずに途中として返す(FR-004)
  if (exhaustedOf(ctx)()) return { refs, next: since, status: "partial" };

  const pages = await collectPages<never>(
    async (position) => {
      const minId = position ?? since;
      const query = new URLSearchParams({
        "activityTypeId[]": COMMENT_ACTIVITY_TYPE,
        count: String(PER_PAGE),
        order: "asc",
        apiKey: token,
      });
      if (minId !== null) query.set("minId", minId);
      const { json } = await requestJson(
        ctx,
        `${base}/projects/${encodeURIComponent(projectKey)}/activities?${query.toString()}`,
        { kind: "comments" },
      );
      const raw = expectArray(json, source.label);
      let maxId = minId === null ? -1 : Number(minId);
      for (const item of raw) {
        if (!isRecord(item)) continue;
        const activityId = item["id"];
        if (typeof activityId === "number") maxId = Math.max(maxId, activityId);
        const key = textAt(item, "project", "projectKey");
        const content = isRecord(item["content"]) ? item["content"] : undefined;
        const keyId = content?.["key_id"];
        const comment = textAt(content, "comment", "content");
        if (key === null || typeof keyId !== "number" || comment === null) continue;
        const id = `backlog:${source.host}/${key}-${String(keyId)}`;
        // 文はここで参照に変えて捨てる(R-04)
        addRefs(refs, id, extractRefs(comment, id));
      }
      if (maxId >= 0) last = String(maxId);
      // 件数が満たないか、位置が進まなければ、最後のページ
      const progressed = minId === null || String(maxId) !== minId;
      return { items: [], next: raw.length < PER_PAGE || !progressed ? null : String(maxId) };
    },
    null,
    PAGE_LIMIT,
    exhaustedOf(ctx),
  );
  return { refs, next: last, status: pages.complete ? "done" : "partial" };
}
