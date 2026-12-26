import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { computeBurndown } from "../../src/core/burndown";
import type { BurndownInput } from "../../src/core/burndown";
import { burndownInputArb, nearDateArb } from "../helpers/arbitraries";

const inputsArb = fc.array(burndownInputArb, { maxLength: 20 });

/** 期間が決まる入力にするため、期限のある課題を1件足す */
const withDue = (tasks: BurndownInput[], due: string): BurndownInput[] => [
  ...tasks,
  {
    kind: "issue",
    closed: false,
    start: null,
    due,
    closedAt: null,
    updatedAt: "2026-01-01T00:00:00Z",
  },
];

test.prop([inputsArb, nearDateArb, nearDateArb])(
  "残りは 0 以上で総件数以下。点の数は 3,660 以下",
  (tasks, due, today) => {
    const result = computeBurndown(withDue(tasks, due), today);
    if (result.kind !== "chart") return;
    expect(result.points.length).toBeLessThanOrEqual(3660);
    for (const point of result.points) {
      if (point.remaining === null) continue;
      expect(point.remaining).toBeGreaterThanOrEqual(0);
      expect(point.remaining).toBeLessThanOrEqual(result.total);
    }
  },
);

test.prop([
  fc.array(fc.record({ closed: fc.boolean(), closedAt: nearDateArb, due: nearDateArb }), {
    minLength: 1,
    maxLength: 20,
  }),
])("完了日をそのまま使う入力では、残りは日が進んでも増えない", (rows) => {
  const tasks: BurndownInput[] = rows.map((row) => ({
    kind: "issue",
    closed: row.closed,
    start: null,
    due: row.due,
    closedAt: row.closedAt,
    updatedAt: "2026-01-01T00:00:00Z",
  }));
  const result = computeBurndown(tasks, "2099-01-01");
  if (result.kind !== "chart") return;
  const values = result.points.map((p) => p.remaining ?? 0);
  for (let i = 1; i < values.length; i++) {
    expect(values[i] ?? 0).toBeLessThanOrEqual(values[i - 1] ?? 0);
  }
});

test.prop([inputsArb, nearDateArb, nearDateArb])(
  "2日以上のとき、最後の日の理想は 0。最初の日が今日以前なら、最初の日の理想はその日の残り",
  (tasks, due, today) => {
    const result = computeBurndown(withDue(tasks, due), today);
    if (result.kind !== "chart" || result.points.length < 2) return;
    expect(result.points.at(-1)?.ideal).toBe(0);
    const first = result.points[0];
    if (first?.remaining !== null && first !== undefined) {
      expect(first.ideal).toBe(first.remaining);
    }
  },
);

test.prop([inputsArb, nearDateArb, nearDateArb])(
  "1日だけの期間は、理想が 0",
  (tasks, due, today) => {
    const result = computeBurndown(withDue(tasks, due), today);
    if (result.kind !== "chart" || result.points.length !== 1) return;
    expect(result.points[0]?.ideal).toBe(0);
  },
);

test.prop([inputsArb, burndownInputArb, nearDateArb, nearDateArb])(
  "課題でないタスクを足しても、結果は同じ",
  (tasks, extra, due, today) => {
    const base = withDue(tasks, due);
    const others: BurndownInput[] = [
      { ...extra, kind: "pull_request" },
      { ...extra, kind: "merge_request" },
    ];
    expect(computeBurndown([...base, ...others], today)).toEqual(computeBurndown(base, today));
  },
);

test.prop([
  inputsArb,
  nearDateArb,
  nearDateArb,
  fc.array(fc.integer(), { minLength: 1, maxLength: 30 }),
])("入力の順番を入れ替えても、結果は同じ", (tasks, due, today, keys) => {
  const base = withDue(tasks, due);
  const shuffled = base
    .map((task, i) => ({ task, key: keys[i % keys.length] ?? 0 }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.task);
  expect(computeBurndown(shuffled, today)).toEqual(computeBurndown(base, today));
});
