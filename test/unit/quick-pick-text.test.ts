import { describe, expect, it } from "vitest";
import { escapeQuickPickText } from "../../src/core/quick-pick-text";

describe("escapeQuickPickText", () => {
  it("$( を \\$( にして、アイコンにならないようにする", () => {
    expect(escapeQuickPickText("a$(rocket)b")).toBe("a\\$(rocket)b");
    expect(escapeQuickPickText("$(x)$(y)")).toBe("\\$(x)\\$(y)");
  });

  it("$( を含まない文字はそのまま", () => {
    expect(escapeQuickPickText("山田 $ 太郎")).toBe("山田 $ 太郎");
  });
});
