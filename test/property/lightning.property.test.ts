import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import { expect } from "vitest";
import { ganttLayout } from "../../src/core/gantt";
import { lightning } from "../../src/core/lightning";
import { dateArb, uniqueTasksArb } from "../helpers/arbitraries";

const badDateArb = fc.constantFrom("2026-13-45", "2026-02-30", "abc", "");
const todayArb = dateArb;

test.prop([todayArb, uniqueTasksArb])("各点は 0〜100% に収まる", (today, tasks) => {
  const line = lightning(today, tasks, ganttLayout(tasks));
  expect(line.todayPercent).toBeGreaterThanOrEqual(0);
  expect(line.todayPercent).toBeLessThanOrEqual(100);
  for (const p of line.points) {
    expect(Number.isFinite(p.percent)).toBe(true);
    expect(p.percent).toBeGreaterThanOrEqual(0);
    expect(p.percent).toBeLessThanOrEqual(100);
    if (p.kind === "late") expect(Number.isInteger(p.lateDays) && p.lateDays >= 1).toBe(true);
  }
});

test.prop([todayArb, uniqueTasksArb])(
  "完了したタスクの点は todayPercent と同じ",
  (today, tasks) => {
    const line = lightning(today, tasks, ganttLayout(tasks));
    tasks.forEach((task, i) => {
      const p = line.points[i];
      if (task.closed && task.due !== null && p !== undefined) {
        expect(p.percent).toBe(line.todayPercent);
      }
    });
  },
);

test.prop([todayArb, uniqueTasksArb, fc.array(fc.nat(), { maxLength: 30 })])(
  "タスクの順番を入れ替えても、タスクごとの点は変わらない",
  (today, tasks, keys) => {
    const base = lightning(today, tasks, ganttLayout(tasks)).points;
    const order = tasks.map((_, i) => i).sort((x, y) => (keys[x] ?? 0) - (keys[y] ?? 0) || x - y);
    const shuffled = order.map((i) => tasks[i] as (typeof tasks)[number]);
    const after = lightning(today, shuffled, ganttLayout(shuffled)).points;
    order.forEach((original, pos) => {
      expect(after[pos]).toEqual(base[original]);
    });
  },
);

test.prop([
  todayArb,
  fc.array(
    fc.record({
      closed: fc.boolean(),
      start: fc.option(dateArb, { nil: null }),
      due: fc.oneof(dateArb, badDateArb, fc.constant(null)),
    }),
    { maxLength: 20 },
  ),
])("不正な日付が混ざっても NaN が出ない", (today, tasks) => {
  const line = lightning(today, tasks, ganttLayout(tasks));
  expect(Number.isNaN(line.todayPercent)).toBe(false);
  for (const p of line.points) expect(Number.isNaN(p.percent)).toBe(false);
});
