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
