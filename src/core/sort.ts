import { topRank } from "./tags";
import type { TaskView } from "./messages";
import type { Task } from "./types";

function compareText(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}

function compareDue(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return compareText(a, b);
}

/** 完了か。閉じた(`closed`)とマージ済み(`merged`)は完了として扱う(FR-005、FR-009) */
function isDone(task: Pick<Task, "closed" | "status">): boolean {
  return task.closed || task.status === "merged" || task.status === "closed";
}

/** 完了していないものが先、その中で期限が近い順、期限がないものは最後。同じ順位は id で決める。 */
export function sortTasks<T extends Pick<Task, "id" | "closed" | "status" | "due">>(
  tasks: readonly T[],
): T[] {
  return [...tasks].sort(
    (a, b) =>
      Number(isDone(a)) - Number(isDone(b)) || compareDue(a.due, b.due) || compareText(a.id, b.id),
  );
}

/**
 * 札の順(FR-020)。持つ札のうち一番上の札の順位の昇順。同じ順位の中は、`sortTasks` と同じ(完了が後ろ、期限の順、`id` の昇順)。
 * 札のない課題と完了したものは、順位が無限大なので最後に来る
 */
export function sortTasksByTags<
  T extends Pick<TaskView, "id" | "closed" | "status" | "due" | "kind" | "review">,
>(tasks: readonly T[]): T[] {
  const ranked = tasks.map((task) => ({ task, rank: topRank(task) }));
  const order = new Map(sortTasks(tasks).map((task, index) => [task, index]));
  return ranked
    .sort((a, b) => {
      if (a.rank !== b.rank) return a.rank < b.rank ? -1 : 1;
      return (order.get(a.task) ?? 0) - (order.get(b.task) ?? 0);
    })
    .map((entry) => entry.task);
}
