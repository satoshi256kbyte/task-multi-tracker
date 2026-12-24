import { describe, expect, it } from "vitest";
import { contrastRatio, FILLED_TAG_COLORS, ICON_COLORS } from "../../src/core/contrast";

describe("コントラスト比(WCAG 2.x の相対輝度)", () => {
  it("黒と白は 21:1、同じ色は 1:1", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#336699", "#336699")).toBeCloseTo(1, 5);
  });

  it("3桁の色も読め、不正な色は NaN", () => {
    expect(contrastRatio("#000", "#fff")).toBeCloseTo(21, 5);
    expect(contrastRatio("red", "#fff")).toBeNaN();
  });

  it("塗りの札は、文字と塗りの色が 4.5:1 以上", () => {
    const tags = Object.keys(FILLED_TAG_COLORS);
    expect(tags).toEqual(expect.arrayContaining(["changes_requested", "ci_failure", "conflict"]));
    for (const colors of Object.values(FILLED_TAG_COLORS)) {
      expect(contrastRatio(colors.text, colors.fill)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("アイコンの色と背景は、明るいテーマと暗いテーマの両方で 3:1 以上", () => {
    for (const theme of ["light", "dark"] as const) {
      const { icon, background } = ICON_COLORS[theme];
      expect(contrastRatio(icon, background)).toBeGreaterThanOrEqual(3);
    }
  });
});
