import { describe, expect, it } from "vitest";
import { computeBurndown } from "../../src/core/burndown";
import type { BurndownInput, BurndownResult } from "../../src/core/burndown";

function issue(over: Partial<BurndownInput> = {}): BurndownInput {
  return {
    kind: "issue",
    closed: false,
    start: null,
    due: null,
    closedAt: null,
    updatedAt: "2026-01-01T00:00:00Z",
    ...over,
  };
}

function chart(result: BurndownResult) {
  if (result.kind !== "chart") throw new Error(`チャートではありません: ${result.reason}`);
  return result;
}

const remainings = (result: BurndownResult): (number | null)[] =>
  chart(result).points.map((p) => p.remaining);
const ideals = (result: BurndownResult): number[] => chart(result).points.map((p) => p.ideal);
const dates = (result: BurndownResult): string[] => chart(result).points.map((p) => p.date);

describe("computeBurndown: チャートにならないとき", () => {
  it("課題が0件(PR と MR だけも含む)は noIssues", () => {
    expect(computeBurndown([], "2026-12-10")).toEqual({ kind: "none", reason: "noIssues" });
    expect(
      computeBurndown(
        [
          issue({ kind: "pull_request", due: "2026-12-10" }),
          issue({ kind: "merge_request", due: "2026-12-10" }),
        ],
        "2026-12-10",
      ),
    ).toEqual({ kind: "none", reason: "noIssues" });
  });

  it("期限のある課題が0件は noDue(開始日だけの課題があっても)", () => {
    expect(computeBurndown([issue(), issue({ start: "2026-12-01" })], "2026-12-10")).toEqual({
      kind: "none",
      reason: "noDue",
    });
  });

  it("PR と MR にだけ期限があっても noDue", () => {
    expect(
      computeBurndown([issue(), issue({ kind: "pull_request", due: "2026-12-10" })], "2026-12-10"),
    ).toEqual({ kind: "none", reason: "noDue" });
  });

  it("期間が3,660日を超えるときは tooLong(3,660日ちょうどは出す)", () => {
    const base = { start: "2020-01-01" };
    expect(computeBurndown([issue({ ...base, due: "2099-01-01" })], "2026-12-10")).toEqual({
      kind: "none",
      reason: "tooLong",
    });
    // 2020-01-01 から 2030-01-01 は両端を含めて 3,654 日
    expect(
      chart(computeBurndown([issue({ ...base, due: "2030-01-01" })], "2026-12-10")),
    ).toBeTruthy();
    // 両端を含めて3,660日: 2020-01-01 + 3,659 日 = 2030-01-07
    expect(
      chart(computeBurndown([issue({ ...base, due: "2030-01-07" })], "2026-12-10")).points,
    ).toHaveLength(3660);
    expect(computeBurndown([issue({ ...base, due: "2030-01-08" })], "2026-12-10")).toEqual({
      kind: "none",
      reason: "tooLong",
    });
  });

  it("判定の順は noIssues、noDue、tooLong", () => {
    // 期限がなく、開始日が遠い課題だけでも noDue(tooLong ではない)
    expect(computeBurndown([issue({ start: "1990-01-01" })], "2026-12-10").kind).toBe("none");
    expect(computeBurndown([issue({ start: "1990-01-01" })], "2026-12-10")).toEqual({
      kind: "none",
      reason: "noDue",
    });
  });
});

describe("computeBurndown: 期間", () => {
  it("始まりは最も早い開始日、終わりは最も遅い期限(両端を含む)", () => {
    const result = computeBurndown(
      [
        issue({ start: "2026-12-03", due: "2026-12-05" }),
        issue({ start: "2026-12-02", due: "2026-12-04" }),
        issue({ due: "2026-12-06" }),
      ],
      "2026-12-31",
    );
    expect(dates(result)).toEqual([
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ]);
  });

  it("開始日のある課題が1件もなければ、最も早い期限が始まり", () => {
    const result = computeBurndown(
      [issue({ due: "2026-12-05" }), issue({ due: "2026-12-03" })],
      "2026-12-31",
    );
    expect(dates(result)).toEqual(["2026-12-03", "2026-12-04", "2026-12-05"]);
  });

  it("PR と MR の日付は期間に影響しない", () => {
    const result = computeBurndown(
      [issue({ due: "2026-12-05" }), issue({ kind: "pull_request", start: "2026-01-01" })],
      "2026-12-31",
    );
    expect(dates(result)).toEqual(["2026-12-05"]);
  });

  it("始まりが終わりより後なら、始まりを終わりに合わせて1日にする", () => {
    const result = computeBurndown(
      [issue({ start: "2026-12-10", due: "2026-12-05" })],
      "2026-12-31",
    );
    expect(dates(result)).toEqual(["2026-12-05"]);
  });

  it("月またぎと閏日の日付を並べる", () => {
    const result = computeBurndown(
      [issue({ start: "2028-02-28", due: "2028-03-01" })],
      "2030-01-01",
    );
    expect(dates(result)).toEqual(["2028-02-28", "2028-02-29", "2028-03-01"]);
  });

  it("開始日も期限もない課題は、期間に影響せず、総件数と残りには数える", () => {
    const result = chart(
      computeBurndown([issue({ due: "2026-12-02", start: "2026-12-01" }), issue()], "2026-12-31"),
    );
    expect(result.total).toBe(2);
    expect(result.points.map((p) => p.remaining)).toEqual([2, 2]);
  });
});

describe("computeBurndown: 残り", () => {
  const period = { start: "2026-12-01", due: "2026-12-05" };

  it("その日の終わりまでに完了日が来た課題を、総件数から引く", () => {
    const result = computeBurndown(
      [
        issue({ ...period, closed: true, closedAt: "2026-12-02" }),
        issue({ closed: true, closedAt: "2026-12-04" }),
        issue({ closed: true, closedAt: "2026-12-04" }),
        issue(),
      ],
      "2026-12-31",
    );
    expect(chart(result).total).toBe(4);
    expect(remainings(result)).toEqual([4, 3, 3, 1, 1]);
  });

  it("完了日が期間の前なら、最初の日の残りから引く", () => {
    const result = computeBurndown(
      [issue({ ...period }), issue({ closed: true, closedAt: "2026-11-01" })],
      "2026-12-31",
    );
    expect(remainings(result)).toEqual([1, 1, 1, 1, 1]);
  });

  it("完了日が期間の後なら、最後の日まで残りに数える", () => {
    const result = computeBurndown(
      [issue({ ...period }), issue({ closed: true, closedAt: "2027-01-01" })],
      "2026-12-31",
    );
    expect(remainings(result)).toEqual([2, 2, 2, 2, 2]);
  });

  it("完了日が最初の日と最後の日と同じ日でも、その日の終わりに引く", () => {
    const result = computeBurndown(
      [
        issue({ ...period, closed: true, closedAt: "2026-12-01" }),
        issue({ closed: true, closedAt: "2026-12-05" }),
      ],
      "2026-12-31",
    );
    expect(remainings(result)).toEqual([1, 1, 1, 1, 0]);
  });

  it("closed が false の課題は、closedAt があっても残りに数える", () => {
    const result = computeBurndown(
      [issue({ ...period, closed: false, closedAt: "2026-12-02" })],
      "2026-12-31",
    );
    expect(remainings(result)).toEqual([1, 1, 1, 1, 1]);
  });

  it("PR と MR は、完了していても数えない", () => {
    const result = computeBurndown(
      [
        issue({ ...period }),
        issue({ kind: "pull_request", closed: true, closedAt: "2026-12-02" }),
        issue({ kind: "merge_request", closed: true, updatedAt: "2026-12-02T00:00:00Z" }),
      ],
      "2026-12-31",
    );
    expect(chart(result).total).toBe(1);
    expect(chart(result).assumed).toBe(0);
    expect(remainings(result)).toEqual([1, 1, 1, 1, 1]);
  });
});

describe("computeBurndown: 完了日をみなす", () => {
  const period = { start: "2026-12-01", due: "2026-12-05" };

  it("closed が true で closedAt が null の課題は、updatedAt の日付の部分に完了したとみなし、件数を数える", () => {
    const result = computeBurndown(
      [
        issue({ ...period, closed: true, updatedAt: "2026-12-03T23:59:59+09:00" }),
        issue({ closed: true, closedAt: "2026-12-02" }),
        issue(),
      ],
      "2026-12-31",
    );
    expect(chart(result).assumed).toBe(1);
    expect(remainings(result)).toEqual([3, 2, 1, 1, 1]);
  });

  it("closedAt がある課題は、みなした件数に入れない", () => {
    const result = computeBurndown(
      [issue({ ...period, closed: true, closedAt: "2026-12-02" })],
      "2026-12-31",
    );
    expect(chart(result).assumed).toBe(0);
  });

  it("updatedAt が日付に読めない課題は、残りに数え、みなした件数にも入れない", () => {
    const result = computeBurndown(
      [issue({ ...period, closed: true, updatedAt: "ふめい" })],
      "2026-12-31",
    );
    expect(chart(result).assumed).toBe(0);
    expect(remainings(result)).toEqual([1, 1, 1, 1, 1]);
  });
});

describe("computeBurndown: 理想の線", () => {
  it("2日以上は、最初の日の残りから最後の日の 0 へまっすぐ引く", () => {
    const result = computeBurndown(
      [
        issue({ start: "2026-12-01", due: "2026-12-05" }),
        issue({ closed: true, closedAt: "2026-12-01" }),
        issue(),
        issue(),
        issue(),
      ],
      "2026-12-31",
    );
    // 最初の日の残りは 4
    expect(ideals(result)).toEqual([4, 3, 2, 1, 0]);
  });

  it("端数も丸めない", () => {
    const result = computeBurndown(
      [issue({ start: "2026-12-01", due: "2026-12-03" }), issue()],
      "2026-12-31",
    );
    expect(ideals(result)).toEqual([2, 1, 0]);
    const odd = computeBurndown(
      [issue({ start: "2026-12-01", due: "2026-12-04" }), issue(), issue(), issue(), issue()],
      "2026-12-31",
    );
    expect(ideals(odd)[1]).toBeCloseTo((5 * 2) / 3);
    expect(ideals(odd)[3]).toBe(0);
  });

  it("1日だけの期間は、理想の線が 0", () => {
    const result = computeBurndown([issue({ due: "2026-12-05" }), issue()], "2026-12-31");
    expect(ideals(result)).toEqual([0]);
  });

  it("最初の日が今日より後でも、理想の線は最初の日の残りから引く", () => {
    const result = computeBurndown(
      [issue({ start: "2026-12-10", due: "2026-12-12" })],
      "2026-12-01",
    );
    expect(ideals(result)).toEqual([1, 0.5, 0]);
  });
});

describe("computeBurndown: 今日", () => {
  const tasks = [
    issue({ start: "2026-12-01", due: "2026-12-05" }),
    issue({ closed: true, closedAt: "2026-12-02" }),
  ];

  it("今日より後の日は remaining が null(今日の日は数える)", () => {
    expect(remainings(computeBurndown(tasks, "2026-12-03"))).toEqual([2, 1, 1, null, null]);
  });

  it("今日が期間の最後の日以降なら、全部の日に remaining がある", () => {
    expect(remainings(computeBurndown(tasks, "2026-12-05"))).toEqual([2, 1, 1, 1, 1]);
    expect(remainings(computeBurndown(tasks, "2027-12-05"))).toEqual([2, 1, 1, 1, 1]);
  });

  it("最初の日が今日より後なら、全部の日で remaining が null", () => {
    expect(remainings(computeBurndown(tasks, "2026-11-30"))).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it("今日が最初の日なら、その日だけ remaining がある", () => {
    expect(remainings(computeBurndown(tasks, "2026-12-01"))).toEqual([2, null, null, null, null]);
  });
});
