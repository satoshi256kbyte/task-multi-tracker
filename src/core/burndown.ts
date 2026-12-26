// バーンダウンチャートの計算(docs/画面構成.md「課題の画面」、specs/010-burndown-chart/data-model.md)。
// 純粋な関数だけ。通信も保存もしない。今日は呼ぶ側が渡す(Date.now() を呼ばない)。
import { toDate } from "./normalize";
import type { TaskKind } from "./types";

/** 計算に使うタスクの項目。`TaskView` をそのまま渡せる */
export interface BurndownInput {
  kind: TaskKind;
  closed: boolean;
  start: string | null;
  due: string | null;
  closedAt: string | null;
  updatedAt: string;
}

export interface BurndownPoint {
  /** YYYY-MM-DD */
  date: string;
  /** その日の終わりの残り。今日より後は null(実線を引かない) */
  remaining: number | null;
  /** 理想の線の値 */
  ideal: number;
}

export type BurndownNone = "noIssues" | "noDue" | "tooLong";

export type BurndownResult =
  | { kind: "chart"; points: BurndownPoint[]; total: number; assumed: number }
  | { kind: "none"; reason: BurndownNone };

/** 期間の日数の上限(docs/セキュリティ.md「大きさの上限」) */
export const MAX_BURNDOWN_DAYS = 3660;

const DAY_MS = 86_400_000;

/** YYYY-MM-DD を、1970-01-01 からの日数にする。実在しない日付は null */
function dayNumber(value: string | null): number | null {
  const date = toDate(value);
  if (date === null) return null;
  return Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
}

function dayString(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** 完了日の日数。完了日がないときは null。みなしたかどうかも返す */
function closedDay(task: BurndownInput): { day: number | null; assumed: boolean } {
  if (!task.closed) return { day: null, assumed: false };
  const given = dayNumber(task.closedAt);
  if (given !== null) return { day: given, assumed: false };
  const guessed = dayNumber(task.updatedAt);
  return { day: guessed, assumed: guessed !== null };
}

/**
 * 日ごとの残りの課題の件数と理想の線を計算する。数えるのは課題だけ。
 * 完了日ごとの表を1回作って累積するので、課題 N 件、日数 D 日で O(N + D)。
 */
export function computeBurndown(tasks: readonly BurndownInput[], today: string): BurndownResult {
  const issues = tasks.filter((task) => task.kind === "issue");
  if (issues.length === 0) return { kind: "none", reason: "noIssues" };

  let earliestStart: number | null = null;
  let earliestDue: number | null = null;
  let latestDue: number | null = null;
  for (const issue of issues) {
    const start = dayNumber(issue.start);
    const due = dayNumber(issue.due);
    if (start !== null && (earliestStart === null || start < earliestStart)) earliestStart = start;
    if (due !== null && (earliestDue === null || due < earliestDue)) earliestDue = due;
    if (due !== null && (latestDue === null || due > latestDue)) latestDue = due;
  }
  if (latestDue === null || earliestDue === null) return { kind: "none", reason: "noDue" };

  const end = latestDue;
  // 始まりが終わりより後なら、始まりを終わりに合わせて1日にする
  const first = Math.min(earliestStart ?? earliestDue, end);
  const count = end - first + 1;
  if (count > MAX_BURNDOWN_DAYS) return { kind: "none", reason: "tooLong" };

  // 完了日ごとの件数。期間の前は最初の日に、期間の後は数えない(最後の日まで残りに数える)
  const closedOn = new Array<number>(count).fill(0);
  let assumed = 0;
  for (const issue of issues) {
    const { day, assumed: wasAssumed } = closedDay(issue);
    if (wasAssumed) assumed += 1;
    if (day === null || day > end) continue;
    const index = Math.max(day, first) - first;
    closedOn[index] = (closedOn[index] ?? 0) + 1;
  }

  const total = issues.length;
  const todayDay = dayNumber(today);
  const points: BurndownPoint[] = [];
  let closedSoFar = 0;
  let firstRemaining = total;
  for (let i = 0; i < count; i++) {
    closedSoFar += closedOn[i] ?? 0;
    const remaining = total - closedSoFar;
    if (i === 0) firstRemaining = remaining;
    const day = first + i;
    points.push({
      date: dayString(day),
      remaining: todayDay !== null && day > todayDay ? null : remaining,
      ideal: count >= 2 ? (firstRemaining * (count - 1 - i)) / (count - 1) : 0,
    });
  }
  return { kind: "chart", points, total, assumed };
}
