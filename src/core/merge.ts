// 控えの統合(docs/データ構造.md「控えの統合の決まり」)。
import { MAX_REFS } from "./refs";
import type { PullRequestState, SourceCache, Task } from "./types";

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

/**
 * コメントの参照を足す(FR-003)。新しい参照を後ろに足し、重複は先に出た方に残し、先頭の50件で切る。
 * 読む文の順が同じなら、何回に分けて足しても同じ結果になる
 */
export function appendCommentRefs(existing: readonly string[], added: readonly string[]): string[] {
  const refs: string[] = [];
  const seen = new Set<string>();
  for (const ref of [...existing, ...added]) {
    if (seen.has(ref)) continue;
    seen.add(ref);
    refs.push(ref);
    if (refs.length === MAX_REFS) break;
  }
  return refs;
}

/**
 * コメントから取り出した参照(タスクの id ごと)を、控えのタスクの `commentRefs` に足す。
 * 控えにないタスクへの参照は足さない(R-06)。元のタスクは書き換えない
 */
export function addCommentRefs(
  tasks: readonly Task[],
  refs: ReadonlyMap<string, readonly string[]>,
): Task[] {
  return tasks.map((task) => {
    const added = refs.get(task.id);
    return added === undefined
      ? task
      : { ...task, commentRefs: appendCommentRefs(task.commentRefs, added) };
  });
}

/**
 * 差分の統合。old に fetched を id で上書きする。fetched にないタスクは残す。
 * 取得では読まない `commentRefs` と `review` は、old の値を引き継ぐ(docs/データ構造.md「控えの統合」)
 */
export function mergeDiff(old: readonly Task[], fetched: readonly Task[]): Task[] {
  const latest = new Map<string, Task>();
  for (const task of fetched) latest.set(task.id, newer(latest.get(task.id), task));
  const merged = new Map<string, Task>();
  for (const task of old) merged.set(task.id, task);
  for (const [id, task] of latest) {
    const before = merged.get(id);
    merged.set(
      id,
      before === undefined
        ? task
        : { ...task, commentRefs: before.commentRefs, review: before.review },
    );
  }
  return [...merged.values()];
}

/**
 * 状態の読み取りの結果を `review` に反映する(FR-016)。課題と完了したものは null。
 * 開いているものは、読めた値に置き換え、読めなかったものは null にする。
 * `states` が null(取得の失敗)なら、開いているものは全部 null。
 * `keepMissing` が true のときは、今回読んでいない開いているものは前の値のまま(Projects の全部取り直しの途中)
 */
export function applyReviews(
  tasks: readonly Task[],
  states: ReadonlyMap<string, PullRequestState> | null,
  keepMissing: boolean,
  /** 状態を呼ばなかったとき、今回取れた PR/MR の id。前の値を捨てて null にする */
  forget: ReadonlySet<string> = new Set(),
): Task[] {
  return tasks.map((task) => {
    if (task.kind === "issue" || task.closed)
      return task.review === null ? task : { ...task, review: null };
    const read = states?.get(task.id);
    if (read !== undefined) return { ...task, review: read };
    if (forget.has(task.id)) return { ...task, review: null };
    return keepMissing && states !== null ? task : { ...task, review: null };
  });
}

/**
 * 取得元ごと取れなかったとき(環境変数がない、401、429 など)の控え。課題と時刻は前のまま残し、
 * 開いている PR/MR の review だけを null にする。古い札を今の状態のように見せないため(docs/全体構成.md)
 */
export function forgetReviews(entry: SourceCache): SourceCache {
  return { ...entry, tasks: applyReviews(entry.tasks, null, false) };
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
