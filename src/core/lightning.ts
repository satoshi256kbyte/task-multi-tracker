// イナズマ線の位置を決める。純粋な関数で、時計は読まず、通信もしない(docs/画面構成.md、data-model.md)。
import { dayNumber, isRealDate } from "./gantt";
import type { GanttLayout } from "./gantt";
import type { Task } from "./types";

export type LightningKind = "none" | "on-time" | "late";

export interface LightningPoint {
  kind: LightningKind;
  /** 0〜100 */
  percent: number;
  /** 1 以上の整数。late のときだけ意味を持つ(それ以外は 0) */
  lateDays: number;
}

export interface LightningLine {
  /** 今日の縦線の位置。0〜100 */
  todayPercent: number;
  /** 入力と同じ順、同じ数。期間がなければ空 */
  points: LightningPoint[];
}

function clamp(value: number): number {
  return Math.min(100, Math.max(0, value));
}

/** 今日(YYYY-MM-DD)を基準に、タスクごとの点を決める。layout は ganttLayout の結果 */
export function lightning(
  today: string,
  tasks: readonly Pick<Task, "closed" | "due">[],
  layout: Pick<GanttLayout, "from" | "to">,
): LightningLine {
  if (layout.from === null || layout.to === null || !isRealDate(today)) {
    return { todayPercent: 0, points: [] };
  }
  const first = dayNumber(layout.from);
  const total = dayNumber(layout.to) - first + 1;
  const todayDay = dayNumber(today);
  // 日の中心で測る(research R-01)。期間の外は端にそろえる
  const place = (day: number): number => clamp(((day - first + 0.5) / total) * 100);
  const todayPercent = place(todayDay);
  const points = tasks.map((task): LightningPoint => {
    if (task.due === null || !isRealDate(task.due)) {
      return { kind: "none", percent: todayPercent, lateDays: 0 };
    }
    const dueDay = dayNumber(task.due);
    if (task.closed || dueDay >= todayDay) {
      return { kind: "on-time", percent: todayPercent, lateDays: 0 };
    }
    return { kind: "late", percent: place(dueDay), lateDays: todayDay - dueDay };
  });
  return { todayPercent, points };
}
