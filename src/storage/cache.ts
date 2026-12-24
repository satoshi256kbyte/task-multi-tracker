// 控え(cache.json)の読み書き。形の正本は docs/データ構造.md、性質は contracts/cache-file.md。
// 保存先のパスを受け取るだけで、VS Code には依存しない。
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { CacheFile, RefetchProgress, SourceCache, Task, TaskKind } from "../core/types";

export interface CacheIo {
  mkdir(dir: string, options: { recursive: true }): Promise<unknown>;
  writeFile(file: string, data: string): Promise<void>;
  readFile(file: string, encoding: "utf8"): Promise<string>;
  rename(from: string, to: string): Promise<void>;
  rm(file: string, options: { force: true }): Promise<void>;
}

const defaultIo: CacheIo = { mkdir, writeFile, readFile, rename, rm };

export function emptyCache(): CacheFile {
  return { version: 2, sources: {} };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === "string");
}

const isTaskKind = (value: unknown): value is TaskKind =>
  value === "issue" || value === "pull_request" || value === "merge_request";

/** REST のページの番号。1 から 20 の整数を表す文字列だけ(FR-006) */
const isPageNumber = (value: string): boolean => /^(?:[1-9]|1\d|20)$/.test(value);

/** GitHub Projects の取得元(GraphQL)。続きは endCursor で、空でない文字列 */
const PROJECTS_KEY = /^github:.+\/(?:orgs|users)\/[^/]+\/projects\/\d+$/;

/** 控え全体を使わない外れ(FR-006、FR-011)。取得元や課題の1件だけを捨てる外れとは分ける */
class CacheShapeError extends Error {}

function isValidNext(sourceKey: string, next: string): boolean {
  if (PROJECTS_KEY.test(sourceKey)) return next !== "";
  // Backlog は、いまのところ offset(0 以上の整数)を続きに持つ
  if (sourceKey.startsWith("backlog:")) return /^\d+$/.test(next);
  return isPageNumber(next);
}

const nullableString = (value: unknown): value is string | null =>
  value === null || typeof value === "string";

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
  return { id, kind, service, title, status, closed, assignee, start, due, url, updatedAt };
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
  const { fetchedAt, complete, tasks } = value;
  const refetch = pickRefetch(sourceKey, value["refetch"]);
  if (
    typeof fetchedAt !== "string" ||
    typeof complete !== "boolean" ||
    !Array.isArray(tasks) ||
    refetch === undefined
  ) {
    return null;
  }
  const picked: Task[] = [];
  for (const raw of tasks as unknown[]) {
    const task = pickTask(raw);
    if (task !== null) picked.push(task);
  }
  return { fetchedAt, complete, tasks: picked, refetch };
}

/** 読んだ値を控えにそろえる。形が違えば null */
function pickCache(value: unknown): CacheFile | null {
  if (!isRecord(value) || value["version"] !== 2) return null;
  const sources = value["sources"];
  if (!isRecord(sources)) return null;
  const entries: [string, SourceCache][] = [];
  for (const [key, raw] of Object.entries(sources)) {
    const entry = pickSourceCache(key, raw);
    if (entry !== null) entries.push([key, entry]);
  }
  // "__proto__" という名前の取得元でも、プロトタイプを書き換えないよう fromEntries で作る
  return { version: 2, sources: Object.fromEntries(entries) };
}

/** ファイルがない、壊れている、version が違う場合は、空の控えを返す(FR-021) */
export async function loadCache(file: string, io: CacheIo = defaultIo): Promise<CacheFile> {
  let text: string;
  try {
    text = await io.readFile(file, "utf8");
  } catch {
    return emptyCache();
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return emptyCache();
  }
  try {
    return pickCache(parsed) ?? emptyCache();
  } catch (error) {
    if (error instanceof CacheShapeError) return emptyCache();
    throw error;
  }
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
