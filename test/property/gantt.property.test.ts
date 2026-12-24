import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import { expect } from "vitest";
import { ganttLayout, ganttTasks, requestCount } from "../../src/core/gantt";
import { dateArb, uniqueTasksArb } from "../helpers/arbitraries";

test.prop([uniqueTasksArb])("棒の左端と幅は、0〜100% の中に収まる", (tasks) => {
  const { rows } = ganttLayout(tasks);
  for (const row of rows) {
    if (row.kind === "none") continue;
    expect(row.left).toBeGreaterThanOrEqual(0);
    expect(row.width).toBeGreaterThan(0);
    expect(row.left + row.width).toBeLessThanOrEqual(100 + 1e-9);
  }
});

test.prop([uniqueTasksArb])("始まる日がない課題は期限だけの印、日付がなければ印なし", (tasks) => {
  const { rows } = ganttLayout(tasks);
  expect(rows).toHaveLength(tasks.length);
  tasks.forEach((task, i) => {
    const row = rows[i];
    if (task.start === null && task.due !== null) expect(row?.kind).toBe("due-only");
    if (task.start === null && task.due === null) expect(row?.kind).toBe("none");
    if (task.start !== null) expect(row?.kind).toBe("bar");
  });
});

test.prop([uniqueTasksArb])("始まる日が期限より後なら、期限の1日だけの棒", (tasks) => {
  const flipped = tasks.map((t) =>
    t.start !== null && t.due !== null && t.start > t.due ? { ...t, start: t.due } : t,
  );
  expect(ganttLayout(tasks).rows).toEqual(ganttLayout(flipped).rows);
});

test.prop([uniqueTasksArb])(
  "ガントに出るのは課題だけで、案内の数は PR と MR の数に一致する",
  (tasks) => {
    const issues = ganttTasks(tasks);
    expect(issues.every((t) => t.kind === "issue")).toBe(true);
    expect(issues).toHaveLength(tasks.filter((t) => t.kind === "issue").length);
    expect(requestCount(tasks)).toBe(tasks.filter((t) => t.kind !== "issue").length);
    expect(issues.length + requestCount(tasks)).toBe(tasks.length);
  },
);

const badDateArb = fc.constantFrom("2026-13-45", "2026-02-30", "abc", "", "2026-1-1");
const maybeBadArb = fc.oneof(dateArb, badDateArb, fc.constant(null));

test.prop([fc.array(fc.record({ start: maybeBadArb, due: maybeBadArb }), { maxLength: 30 })])(
  "不正な日付が混ざっても、期間と棒の位置に NaN が出ない",
  (tasks) => {
    const { from, to, rows } = ganttLayout(tasks);
    for (const v of [from, to]) if (v !== null) expect(v).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const row of rows) {
      if (row.kind === "none") continue;
      expect(Number.isFinite(row.left)).toBe(true);
      expect(Number.isFinite(row.width)).toBe(true);
    }
  },
);
