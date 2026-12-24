// 控えの統合(docs/データ構造.md「控えの統合の決まり」)。
import type { SourceCache, Task } from "./types";

/** 一度も取っていない取得元の `fetchedAt`。型が文字列なので、空の文字列で表す */
export const NEVER_FETCHED = "";

/** 控えの項目から、最後に取った時刻を読む。項目がない、または一度も取っていなければ null */
export function fetchedAtOf(entry: Pick<SourceCache, "fetchedAt"> | undefined): string | null {
  return entry === undefined || entry.fetchedAt === NEVER_FETCHED ? null : entry.fetchedAt;
}

/** 同じ id が2つあるときは、updatedAt が新しい方。同じなら後に来た方 */
function newer(current: Task | undefined, candidate: Task): Task {
  if (current === undefined) return candidate;
  return Date.parse(candidate.updatedAt) >= Date.parse(current.updatedAt) ? candidate : current;
}

/** 差分の統合。old に fetched を id で上書きする。fetched にないタスクは残す */
export function mergeDiff(old: readonly Task[], fetched: readonly Task[]): Task[] {
  const latest = new Map<string, Task>();
  for (const task of fetched) latest.set(task.id, newer(latest.get(task.id), task));
  const merged = new Map<string, Task>();
  for (const task of old) merged.set(task.id, task);
  for (const [id, task] of latest) merged.set(id, task);
  return [...merged.values()];
}

export interface FullMergeResult {
  tasks: Task[];
  /** この全部取り直しの回で、これまでに取れたタスクの id。最後まで届いたら空 */
  seenIds: string[];
}

/**
 * 全部取り直しの統合。途中なら差分と同じく上書きし、取れた id を seenIds に足す。
 * 最後まで届いたら、seenIds と fetched のどちらにもない id のタスクを外す
 */
export function mergeFull(
  old: readonly Task[],
  fetched: readonly Task[],
  seenIds: readonly string[],
  finished: boolean,
): FullMergeResult {
  const merged = mergeDiff(old, fetched);
  const seen = new Set([...seenIds, ...fetched.map((task) => task.id)]);
  if (!finished) return { tasks: merged, seenIds: [...seen] };
  return { tasks: merged.filter((task) => seen.has(task.id)), seenIds: [] };
}

/**
 * 案件の中で、同じ id のタスクが複数の取得元から来たときの統合(FR-004、FR-013)。
 * 1つにまとめ、取得元は updatedAt が新しい方。同じなら後に来た方。順番は最初に出た位置のまま
 */
export function mergeAcrossSources<T extends Pick<Task, "id" | "updatedAt">>(
  items: readonly T[],
): T[] {
  const latest = new Map<string, T>();
  for (const item of items) {
    const current = latest.get(item.id);
    if (current === undefined || Date.parse(item.updatedAt) >= Date.parse(current.updatedAt)) {
      latest.set(item.id, item);
    }
  }
  return [...latest.values()];
}
