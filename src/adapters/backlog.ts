// Backlog(docs/外部API.md「Backlog」)。認証はクエリの apiKey。
import type { ResolvedSource } from "../config/settings";
import { normalizeTask, toDate } from "../core/normalize";
import type { Task } from "../core/types";
import { collectPages, requestJson, type HttpContext } from "./http";
import {
  expectArray,
  invalidResponse,
  isRecord,
  lastSegment,
  restResume,
  text,
  textAt,
} from "./json";
import type { FetchOptions, FetchResult } from "./types";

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
  return normalizeTask({
    id: `backlog:${host}/${key}`,
    kind: "issue",
    service: "backlog",
    title,
    status,
    closed: statusId === CLOSED_STATUS_ID,
    assignee: textAt(raw, "assignee", "name"),
    start: text(raw["startDate"]),
    due: text(raw["dueDate"]),
    url: `https://${host}/view/${key}`,
    updatedAt,
  });
}

export async function fetchBacklog(
  source: ResolvedSource,
  token: string,
  options: FetchOptions,
): Promise<FetchResult> {
  const { protocol } = new URL(source.url);
  const base = `${protocol}//${source.host}/api/v2`;
  const ctx: HttpContext = { allowedHost: source.host, sourceLabel: source.label, headers: {} };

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
  const pages = await collectPages<Task>(async (position) => {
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
  }, restResume(refetch?.resume));
  // 全部取り直しの続きは、止まったページの1つ前から。回の間に課題が消えても取りこぼさない
  const next =
    refetch !== undefined && pages.next !== null ? String(Number(pages.next) - 1) : pages.next;
  return { tasks: pages.items, complete: pages.complete, next };
}
