import { describe, expect, it } from "vitest";
import { tokenEnvNames } from "../../src/core/token-names";

describe("tokenEnvNames(FR-014、research R-08、R-10)", () => {
  it("割り当ての tokenEnv と、キーのある案件ごとの <tokenEnv>_<キー> だけを返す", () => {
    const names = tokenEnvNames(
      [{ tokenEnv: "GITHUB_TOKEN" }, { tokenEnv: "GITLAB_TOKEN" }],
      [{ key: "A" }, { key: "B" }, {}],
    );
    expect(names).toEqual([
      "GITHUB_TOKEN",
      "GITHUB_TOKEN_A",
      "GITHUB_TOKEN_B",
      "GITLAB_TOKEN",
      "GITLAB_TOKEN_A",
      "GITLAB_TOKEN_B",
    ]);
  });

  it("重複を除く", () => {
    expect(
      tokenEnvNames([{ tokenEnv: "T" }, { tokenEnv: "T" }], [{ key: "A" }, { key: "A" }]),
    ).toEqual(["T", "T_A"]);
  });

  it("キーが空の案件と、割り当てがないときは、増やさない", () => {
    expect(tokenEnvNames([], [{ key: "A" }])).toEqual([]);
    expect(tokenEnvNames([{ tokenEnv: "T" }], [{ key: "" }])).toEqual(["T"]);
  });
});
