// ガントの棒の位置を決める。日付だけから作り、通信はしない(docs/データ構造.md、docs/品質.md)。
import type { Task } from "./types";

/** bar は期間の棒、due-only は始まる日がない課題の期限だけの印、none は日付がない課題 */
export type GanttRow = { kind: "bar" | "due-only"; left: number; width: number } | { kind: "none" };

export interface GanttLayout {
  /** 左端の日(YYYY-MM-DD)。日付が1つもなければ null */
  from: string | null;
  /** 右端の日(YYYY-MM-DD)。日付が1つもなければ null */
  to: string | null;
  /** 入力と同じ順番、同じ数 */
  rows: GanttRow[];
}

const DAY_MS = 86_400_000;

/** YYYY-MM-DD の形で、Date に直して同じ文字に戻る日だけを実在とする */
export function isRealDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const ms = Date.parse(`${date}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === date;
}

export function dayNumber(date: string): number {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
}

/** 実在しない日付は null(日付なし)と同じ扱いにする */
function validDay(date: string | null): number | null {
  return date === null || !isRealDate(date) ? null : dayNumber(date);
}

function dayText(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

interface Span {
  kind: "bar" | "due-only";
  first: number;
  last: number;
}

/** 開始が期限より後なら、期限の1日だけにする。開始だけなら、開始の1日だけにする */
function spanOf(task: Pick<Task, "start" | "due">): Span | null {
  const start = validDay(task.start);
  const due = validDay(task.due);
  if (start === null) return due === null ? null : { kind: "due-only", first: due, last: due };
  if (due === null) return { kind: "bar", first: start, last: start };
  return start > due
    ? { kind: "bar", first: due, last: due }
    : { kind: "bar", first: start, last: due };
}

/** 全タスクの日付が入る範囲を 0〜100% として、棒の左端と幅(%)を返す */
export function ganttLayout(tasks: readonly Pick<Task, "start" | "due">[]): GanttLayout {
  const spans = tasks.map(spanOf);
  const found = spans.filter((s): s is Span => s !== null);
  if (found.length === 0)
    return { from: null, to: null, rows: spans.map(() => ({ kind: "none" })) };
  const min = Math.min(...found.map((s) => s.first));
  const max = Math.max(...found.map((s) => s.last));
  const total = max - min + 1;
  return {
    from: dayText(min),
    to: dayText(max),
    rows: spans.map((s) =>
      s === null
        ? { kind: "none" }
        : {
            kind: s.kind,
            left: ((s.first - min) / total) * 100,
            width: ((s.last - s.first + 1) / total) * 100,
          },
    ),
  };
}

/** ガントに棒を出すのは課題だけ。PR と MR は一覧にだけ出す(FR-010) */
export function ganttTasks<T extends Pick<Task, "kind">>(tasks: readonly T[]): T[] {
  return tasks.filter((t) => t.kind === "issue");
}

/** ガントに出さない PR と MR の数。マージ済みと閉じたものも含む(FR-010) */
export function requestCount(tasks: readonly Pick<Task, "kind">[]): number {
  return tasks.length - ganttTasks(tasks).length;
}
