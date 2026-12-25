import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { formatCsvUsageLine, formatUsageLine } from "../../src/core/usage-line";
import type { CallUsage } from "../../src/core/types";

function usage(partial: Partial<CallUsage> = {}, counts = [3, 1, 2]): CallUsage {
  const [issues = 0, reviews = 0, comments = 0] = counts;
  return {
    total: issues + reviews + comments,
    byKind: { issues, reviews, comments },
    remaining: null,
    ...partial,
  };
}

describe("formatUsageLine(FR-008)", () => {
  it("残りが分からないときは、呼び出しの数だけ", () => {
    expect(formatUsageLine("github.com/org/repo", usage())).toBe(
      "github.com/org/repo: 呼び出し 6 回(課題 3、状態 1、コメント 2)",
    );
  });

  it("残りが 0 以上の整数なら、「、残り {x}」を付ける", () => {
    expect(formatUsageLine("a/b", usage({ remaining: 17 }))).toBe(
      "a/b: 呼び出し 6 回(課題 3、状態 1、コメント 2)、残り 17",
    );
    expect(formatUsageLine("a/b", usage({ remaining: 0 }))).toContain("、残り 0");
  });

  it("4 桁以上には「,」を付け、3 桁以下には付けない", () => {
    expect(formatUsageLine("a/b", usage({ remaining: 4998 }))).toContain("、残り 4,998");
    expect(formatUsageLine("a/b", usage({ remaining: 999 }))).toContain("、残り 999");
    expect(formatUsageLine("a/b", usage({ remaining: 1000 }))).toContain("、残り 1,000");
    expect(formatUsageLine("a/b", usage({ remaining: 1234567 }))).toContain("、残り 1,234,567");
  });

  it("負、小数、数でない残りは付けない", () => {
    for (const remaining of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(formatUsageLine("a/b", usage({ remaining }))).not.toContain("残り");
    }
  });

  it("呼び出しが 0 回の行", () => {
    expect(formatUsageLine("a/b", usage({}, [0, 0, 0]))).toBe(
      "a/b: 呼び出し 0 回(課題 0、状態 0、コメント 0)",
    );
  });
});

test.prop([fc.string(), fc.string({ minLength: 1 })])(
  "文字列の残りは、改行や長い文字列でも行に入らない",
  (text, extra) => {
    const raw = `${text}\n${extra}`;
    const line = formatUsageLine("a/b", usage({ remaining: raw as unknown as number }));
    expect(line).not.toContain("残り");
    expect(line).not.toContain("\n");
  },
);

test.prop([fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER })])(
  "整数の残りは、「,」を除くと元の数になる",
  (remaining) => {
    const line = formatUsageLine("a/b", usage({ remaining }));
    const match = /、残り ([0-9,]+)$/.exec(line);
    expect(match?.[1]?.replaceAll(",", "")).toBe(String(remaining));
  },
);

describe("formatCsvUsageLine(FR-016)", () => {
  it("取得元の名前と件数だけの行にする", () => {
    expect(formatCsvUsageLine("PROJ_A", 12)).toBe("PROJ_A: CSV を読みました(12 件)");
    expect(formatCsvUsageLine("PROJ_A", 0)).toBe("PROJ_A: CSV を読みました(0 件)");
  });
});
