// PR と MR の札の決め方、順位、絞り込み、数え(docs/画面構成.md「課題の画面」)。
// 一覧、ガント、絞り込み、並びが同じ関数を使う。札は保存せず、毎回 review から計算する。
import type { TaskView } from "./messages";

export type Tag =
  | "draft"
  | "approved"
  | "changes_requested"
  | "unapproved"
  | "unknown"
  | "ci_success"
  | "ci_failure"
  | "ci_running"
  | "conflict";

/** 札の全種類。絞り込みの帯の並び */
export const ALL_TAGS: readonly Tag[] = [
  "draft",
  "approved",
  "changes_requested",
  "unapproved",
  "unknown",
  "ci_success",
  "ci_failure",
  "ci_running",
  "conflict",
];

/** 札の文字(固定の表)。外から来た値は使わない */
export const TAG_LABELS: Record<Tag, string> = {
  draft: "下書き",
  approved: "承認済み",
  changes_requested: "要修正",
  unapproved: "未承認",
  unknown: "不明",
  ci_success: "CI ✓",
  ci_failure: "CI ✗",
  ci_running: "CI …",
  conflict: "競合",
};

const RANKS: Record<Tag, number> = {
  conflict: 0,
  ci_failure: 1,
  changes_requested: 2,
  unknown: 3,
  ci_running: 4,
  unapproved: 5,
  draft: 6,
  approved: 7,
  ci_success: 8,
};

type TagInput = Pick<TaskView, "kind" | "closed" | "status" | "review">;

const APPROVAL_TAGS = {
  approved: "approved",
  changes_requested: "changes_requested",
  none: "unapproved",
} as const;

const CI_TAGS = { success: "ci_success", failure: "ci_failure", running: "ci_running" } as const;

/** 開いている PR/MR が持つ札。並びは下書き、承認(または不明)、CI、競合 */
export function deriveTags(task: TagInput): Tag[] {
  if (task.kind === "issue" || task.closed) return [];
  const tags: Tag[] = [];
  if (task.status === "draft") tags.push("draft");
  const { review } = task;
  if (review === null) return [...tags, "unknown"];
  tags.push(
    Object.hasOwn(APPROVAL_TAGS, review.approval) ? APPROVAL_TAGS[review.approval] : "unknown",
  );
  if (review.ci !== null && Object.hasOwn(CI_TAGS, review.ci)) tags.push(CI_TAGS[review.ci]);
  if (review.conflict === true) tags.push("conflict");
  return tags;
}

/** 小さいほど上。競合 0、CI ✗ 1、要修正 2、不明 3、CI … 4、未承認 5、下書き 6、承認済み 7、CI ✓ 8 */
export function tagRank(tag: Tag): number {
  return RANKS[tag];
}

/** 持つ札の順位の最小。札がなければ無限大(最後) */
export function topRank(task: TagInput): number {
  return Math.min(Number.POSITIVE_INFINITY, ...deriveTags(task).map(tagRank));
}

/** ガントの枝の行に出す札。札の順の上から max 個と、出しきれなかった数(docs/画面構成.md) */
export function branchTags(task: TagInput, max = 2): { shown: Tag[]; hidden: number } {
  const sorted = [...deriveTags(task)].sort((a, b) => tagRank(a) - tagRank(b));
  return { shown: sorted.slice(0, max), hidden: Math.max(0, sorted.length - max) };
}

/** 選んだ札のどれかを持てば true。何も選んでいなければ true */
export function matchesTags(task: TagInput, selected: ReadonlySet<Tag>): boolean {
  if (selected.size === 0) return true;
  return deriveTags(task).some((tag) => selected.has(tag));
}

/** 札ごとの件数。9項目すべてを返す(0 件も) */
export function countTags(tasks: readonly TagInput[]): Record<Tag, number> {
  const counts = Object.fromEntries(ALL_TAGS.map((tag) => [tag, 0])) as Record<Tag, number>;
  for (const task of tasks) for (const tag of deriveTags(task)) counts[tag] += 1;
  return counts;
}
