import { describe, expect, it } from "vitest";
import { ganttLayout } from "../../src/core/gantt";
import { lightning } from "../../src/core/lightning";

type T = { closed: boolean; start: string | null; due: string | null };
const task = (due: string | null, closed = false, start: string | null = null): T => ({
  closed,
  start,
  due,
});
const run = (today: string, tasks: T[]) => lightning(today, tasks, ganttLayout(tasks));

describe("lightning", () => {
  // 期間は 2026-12-01〜2026-12-10(10日)。日の中心で測るので、12-01 は 5%、12-10 は 95%
  const span = [task("2026-12-10", true, "2026-12-01")];

  it("完了と、期限が今日以降の未完了は on-time で、今日の縦線の上に置く(US1-1、US1-2)", () => {
    const tasks = [...span, task("2026-12-08"), task("2026-12-05"), task("2026-12-03", true)];
    const line = run("2026-12-05", tasks);
    expect(line.todayPercent).toBeCloseTo(45);
    expect(line.points.map((p) => p.kind)).toEqual(["on-time", "on-time", "on-time", "on-time"]);
    for (const p of line.points) expect(p.percent).toBeCloseTo(45);
  });

  it("今日より前の未完了は late で、lateDays は期限から今日までのカレンダー日数(US1-1)", () => {
    const line = run("2026-12-05", [...span, task("2026-12-02"), task("2026-12-04")]);
    const [, far, near] = line.points;
    expect(far).toMatchObject({ kind: "late", lateDays: 3 });
    expect(far?.percent).toBeCloseTo(15);
    expect(near).toMatchObject({ kind: "late", lateDays: 1 });
    expect(near?.percent).toBeCloseTo(35);
  });

  it("遅れが大きいほど、点は左にある", () => {
    const line = run("2026-12-09", [...span, task("2026-12-02"), task("2026-12-06")]);
    expect(line.points[1]?.percent).toBeLessThan(line.points[2]?.percent ?? 0);
  });

  it("期限なしと不正な日付は none", () => {
    const line = run("2026-12-05", [...span, task(null), task("2026-13-45"), task("abc")]);
    expect(line.points.slice(1).map((p) => p.kind)).toEqual(["none", "none", "none"]);
    for (const p of line.points) expect(Number.isFinite(p.percent)).toBe(true);
  });

  it("期限が今日と同じ日は遅れなし", () => {
    const line = run("2026-12-05", [...span, task("2026-12-05")]);
    expect(line.points[1]?.kind).toBe("on-time");
  });

  it("今日が期間の前なら 0、後なら 100。lateDays は実際の今日から数える(US1-3)", () => {
    expect(run("2026-11-20", [...span, task("2026-12-05")]).todayPercent).toBe(0);
    const after = run("2027-01-10", [...span, task("2026-12-05")]);
    expect(after.todayPercent).toBe(100);
    expect(after.points[1]).toMatchObject({ kind: "late", lateDays: 36 });
    expect(after.points[0]?.percent).toBe(100);
  });

  it("期限が期間の始まりより前なら percent は 0(Q5)", () => {
    const line = lightning("2026-12-05", [task("2026-11-01")], {
      from: "2026-12-01",
      to: "2026-12-10",
    });
    expect(line.points[0]).toMatchObject({ kind: "late", percent: 0, lateDays: 34 });
  });

  it("期間なし(from が null)は points が空", () => {
    const line = lightning("2026-12-05", [task(null)], { from: null, to: null });
    expect(line.points).toEqual([]);
  });

  it("日の中心で測る(R-01)。1日だけの期間は 50%", () => {
    const one = run("2026-12-05", [task("2026-12-05")]);
    expect(one.todayPercent).toBe(50);
  });

  it("実在しない日付が混ざっても NaN と 9999 超の日数が出ない(US2-4)", () => {
    const line = run("2026-12-05", [...span, task("2026-02-30"), task("2026-13-45")]);
    for (const p of line.points) {
      expect(Number.isNaN(p.percent)).toBe(false);
      expect(p.lateDays).toBeLessThanOrEqual(9999);
    }
  });
});
