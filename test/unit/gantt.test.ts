import { describe, expect, test } from "vitest";
import { dayNumber, ganttLayout, isRealDate } from "../../src/core/gantt";

const BAD = ["2026-13-45", "2026-02-30", "abc"];

describe("不正な日付", () => {
  test.each(BAD)("%s の期限は日付なしとして扱い、期間に NaN を入れない", (bad) => {
    const layout = ganttLayout([
      { start: null, due: bad },
      { start: null, due: "2026-03-10" },
    ]);
    expect(layout.rows[0]).toEqual({ kind: "none" });
    expect(layout.from).toBe("2026-03-10");
    expect(layout.to).toBe("2026-03-10");
  });

  test.each(BAD)("%s の始まる日は日付なしとして扱う", (bad) => {
    const layout = ganttLayout([{ start: bad, due: "2026-03-10" }]);
    expect(layout.rows[0]?.kind).toBe("due-only");
    expect(layout.from).toBe("2026-03-10");
  });

  test("不正な日付だけなら期間なし", () => {
    const layout = ganttLayout([{ start: "abc", due: "2026-02-30" }]);
    expect(layout).toEqual({ from: null, to: null, rows: [{ kind: "none" }] });
  });

  test("実在の日付だけを実在とする", () => {
    expect(isRealDate("2026-02-28")).toBe(true);
    expect(isRealDate("2024-02-29")).toBe(true);
    expect(isRealDate("2026-02-30")).toBe(false);
    expect(isRealDate("2026-1-1")).toBe(false);
    expect(dayNumber("2026-03-10")).toBe(
      Math.floor(Date.parse("2026-03-10T00:00:00Z") / 86_400_000),
    );
  });
});
