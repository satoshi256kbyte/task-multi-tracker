// 控え(cache.json)の読み書き。形の正本は docs/データ構造.md、性質は contracts/cache-file.md。
// 保存先のパスを受け取るだけで、VS Code には依存しない。
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { CACHE_SHAPE_CHANGED } from "../core/messages";
import { toDate } from "../core/normalize";
import { isRef, MAX_REFS } from "../core/refs";
import type {
  CacheFile,
  PullRequestState,
  RefetchProgress,
  SourceCache,
  Task,
  TaskKind,
} from "../core/types";

export interface CacheIo {
  mkdir(dir: string, options: { recursive: true }): Promise<unknown>;
  writeFile(file: string, data: string): Promise<void>;
  readFile(file: string, encoding: "utf8"): Promise<string>;
  rename(from: string, to: string): Promise<void>;
  rm(file: string, options: { force: true }): Promise<void>;
}

const defaultIo: CacheIo = { mkdir, writeFile, readFile, rename, rm };

export function emptyCache(): CacheFile {
  return { version: 5, sources: {} };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === "string");
}

const isTaskKind = (value: unknown): value is TaskKind =>
  value === "issue" || value === "pull_request" || value === "merge_request";

/**
 * REST のページの番号。1 以上の整数を表す文字列だけ(FR-006)。
 * 1回に取るのは20ページまでだが、続きの位置は回を重ねると20を超えるので、上限は置かない(docs/データ構造.md)
 */
const isPageNumber = (value: string): boolean => /^[1-9]\d*$/.test(value);

/** GitHub Projects の取得元(GraphQL)。続きは endCursor で、空でない文字列 */
const PROJECTS_KEY = /^(?:[A-Z0-9_]{1,32}@)?github:.+\/(?:orgs|users)\/[^/]+\/projects\/\d+$/;

/** 控え全体を使わない外れ(FR-006、FR-011)。取得元や課題の1件だけを捨てる外れとは分ける */
class CacheShapeError extends Error {}

function isValidNext(sourceKey: string, next: string): boolean {
  if (PROJECTS_KEY.test(sourceKey)) return next !== "";
  return isPageNumber(next);
}

const nullableString = (value: unknown): value is string | null =>
  value === null || typeof value === "string";

/** 参照の配列。50件までで、各要素が参照の形でなければ控え全体を使わない(FR-009) */
function pickRefs(value: unknown): string[] {
  if (!isStringArray(value) || value.length > MAX_REFS || !value.every(isRef)) {
    throw new CacheShapeError();
  }
  return value;
}

/**
 * `closedAt` は、課題で `closed` が true のとき、`toDate` を通って同じ値になる文字列だけ。
 * 欠け、型違い、存在しない日付、課題でないタスク、`closed` が false は `null` にする(控え全体は捨てない)
 */
function pickClosedAt(value: unknown, kind: TaskKind, closed: boolean): string | null {
  if (kind !== "issue" || !closed) return null;
  if (typeof value !== "string") return null;
  return toDate(value) === value && value.length === 10 ? value : null;
}

/** `review` は `null` か欠けていれば `null`。外れた値も `null` にする(控え全体は捨てない) */
function pickReview(value: unknown): PullRequestState | null {
  if (!isRecord(value)) return null;
  const { approval, ci, conflict } = value;
  if (approval !== "approved" && approval !== "changes_requested" && approval !== "none") {
    return null;
  }
  if (ci !== null && ci !== "success" && ci !== "failure" && ci !== "running") return null;
  if (conflict !== null && typeof conflict !== "boolean") return null;
  return { approval, ci, conflict };
}

/** 知っている項目だけを取り出す。形が違えば null。トークンなどの知らない項目は持ち越さない */
function pickTask(value: unknown): Task | null {
  if (!isRecord(value)) return null;
  if (!isTaskKind(value["kind"])) throw new CacheShapeError();
  const { id, kind, service, title, status, closed, assignee, start, due, url, updatedAt } = value;
  if (
    typeof id !== "string" ||
    !isTaskKind(kind) ||
    (service !== "backlog" && service !== "github" && service !== "gitlab") ||
    typeof title !== "string" ||
    typeof status !== "string" ||
    typeof closed !== "boolean" ||
    !nullableString(assignee) ||
    !nullableString(start) ||
    !nullableString(due) ||
    typeof url !== "string" ||
    !url.startsWith("https://") ||
    typeof updatedAt !== "string"
  ) {
    return null;
  }
  const refs = pickRefs(value["refs"]);
  const commentRefs = pickRefs(value["commentRefs"]);
  const review = pickReview(value["review"]);
  return {
    id,
    kind,
    service,
    title,
    status,
    closed,
    assignee,
    start,
    due,
    closedAt: pickClosedAt(value["closedAt"], kind, closed),
    url,
    updatedAt,
    refs,
    commentRefs,
    review,
  };
}

function pickRefetch(sourceKey: string, value: unknown): RefetchProgress | null | undefined {
  if (value === null) return null;
  if (!isRecord(value)) return undefined;
  const { startedAt, next, stream, seenIds } = value;
  if (stream !== "issues" && stream !== "merge_requests") throw new CacheShapeError();
  if (typeof next === "string" && !isValidNext(sourceKey, next)) throw new CacheShapeError();
  if (typeof startedAt !== "string" || typeof next !== "string" || !isStringArray(seenIds)) {
    return undefined;
  }
  return { startedAt, next, stream, seenIds };
}

function pickSourceCache(sourceKey: string, value: unknown): SourceCache | null {
  if (!isRecord(value)) return null;
  const { fetchedAt, complete, tasks, commentsSince } = value;
  const refetch = pickRefetch(sourceKey, value["refetch"]);
  if (
    typeof fetchedAt !== "string" ||
    typeof complete !== "boolean" ||
    !Array.isArray(tasks) ||
    refetch === undefined
  ) {
    return null;
  }
  if (!nullableString(commentsSince)) throw new CacheShapeError();
  const picked: Task[] = [];
  for (const raw of tasks as unknown[]) {
    const task = pickTask(raw);
    if (task !== null) picked.push(task);
  }
  return { fetchedAt, complete, tasks: picked, commentsSince, refetch };
}

/** 読んだ値を控えにそろえる。形が違えば null */
function pickCache(value: unknown): CacheFile | null {
  if (!isRecord(value) || value["version"] !== 5) return null;
  const sources = value["sources"];
  if (!isRecord(sources)) return null;
  const entries: [string, SourceCache][] = [];
  for (const [key, raw] of Object.entries(sources)) {
    const entry = pickSourceCache(key, raw);
    if (entry !== null) entries.push([key, entry]);
  }
  // "__proto__" という名前の取得元でも、プロトタイプを書き換えないよう fromEntries で作る
  return { version: 5, sources: Object.fromEntries(entries) };
}

/** 控えと、版が違う控えを捨てたときだけの通知の文(それ以外は null)(FR-015) */
export interface LoadedCache {
  cache: CacheFile;
  notice: string | null;
}

/** ファイルがない、壊れている、version が違う場合は、空の控えを返す(FR-021)。版が違うときだけ通知の文を付ける */
export async function loadCacheWithNotice(
  file: string,
  io: CacheIo = defaultIo,
): Promise<LoadedCache> {
  const empty = { cache: emptyCache(), notice: null };
  let text: string;
  try {
    text = await io.readFile(file, "utf8");
  } catch {
    return empty;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return empty;
  }
  if (isRecord(parsed) && typeof parsed["version"] === "number" && parsed["version"] !== 5) {
    return { cache: emptyCache(), notice: CACHE_SHAPE_CHANGED };
  }
  try {
    return { cache: pickCache(parsed) ?? emptyCache(), notice: null };
  } catch (error) {
    if (error instanceof CacheShapeError) return empty;
    throw error;
  }
}

/** ファイルがない、壊れている、version が違う場合は、空の控えを返す(FR-021) */
export async function loadCache(file: string, io: CacheIo = defaultIo): Promise<CacheFile> {
  return (await loadCacheWithNotice(file, io)).cache;
}

/**
 * 一時ファイルに書いてから名前を変える。途中で止まっても、前の控えは壊れない。
 * `usedKeys` にない取得元(どの案件も使わない取得元)の項目は、ここで消す。
 */
export async function saveCache(
  file: string,
  cache: CacheFile,
  usedKeys: ReadonlySet<string>,
  io: CacheIo = defaultIo,
): Promise<void> {
  const kept = pickCache({
    version: cache.version,
    sources: Object.fromEntries(Object.entries(cache.sources).filter(([key]) => usedKeys.has(key))),
  });
  const body = JSON.stringify(kept ?? emptyCache());
  const temp = `${file}.${String(process.pid)}.tmp`;
  await io.mkdir(path.dirname(file), { recursive: true });
  try {
    await io.writeFile(temp, body);
    await io.rename(temp, file);
  } catch (error) {
    await io.rm(temp, { force: true });
    throw error;
  }
}
