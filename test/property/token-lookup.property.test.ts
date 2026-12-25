import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { lookupToken } from "../../src/config/env";
import type { ResolvedSource } from "../../src/config/settings";

const source: Pick<ResolvedSource, "service" | "url"> = {
  service: "github",
  url: "https://github.com/o/r",
};
const keyArb = fc.option(fc.stringMatching(/^[A-Z0-9_]{1,32}$/), { nil: undefined });
const valueArb = fc.option(fc.string({ minLength: 0, maxLength: 12 }), { nil: undefined });

test.prop([keyArb, valueArb, valueArb])(
  "探す名前は高々2つで、_<キー> 付きと元の名前だけ。値は名前の並びに入らない",
  (key, keyed, base) => {
    const env: Record<string, string | undefined> = {};
    if (key !== undefined) env[`GITHUB_TOKEN_${key}`] = keyed;
    env["GITHUB_TOKEN"] = base;
    const result = lookupToken(source, [], key, env);
    if (result.kind === "missing") {
      expect(result.envNames.length).toBeLessThanOrEqual(2);
      expect(result.envNames).toEqual(
        key === undefined ? ["GITHUB_TOKEN"] : [`GITHUB_TOKEN_${key}`, "GITHUB_TOKEN"],
      );
      return;
    }
    expect(result.kind).toBe("token");
    if (result.kind !== "token") return;
    expect(result.token).not.toBe("");
    expect(["GITHUB_TOKEN", `GITHUB_TOKEN_${key ?? ""}`]).toContain(result.envName);
    if (key === undefined) expect(result.envName).toBe("GITHUB_TOKEN");
    expect(result.baseEnvName).toBe("GITHUB_TOKEN");
    expect(env[result.envName]).toBe(result.token);
  },
);
