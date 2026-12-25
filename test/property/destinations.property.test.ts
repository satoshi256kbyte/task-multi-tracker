import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import type { CredentialRule, ResolvedSource } from "../../src/config/settings";
import { destinationKey, destinationOf, needsConfirmation } from "../../src/core/destinations";

const keyArb = fc.option(fc.stringMatching(/^[A-Z0-9_]{1,32}$/), { nil: undefined });
const pathArb = fc.stringMatching(/^[a-z0-9]{1,8}\/[a-z0-9]{1,8}$/);

function github(path: string): ResolvedSource {
  const url = `https://github.com/${path}`;
  return {
    sourceId: `github:github.com/${path}`,
    key: `github:github.com/${path}`,
    service: "github",
    host: "github.com",
    url,
    label: path,
  };
}

test.prop([keyArb, pathArb])("デフォルトの組は、案件のキーが付いても確かめ不要", (key, path) => {
  const envName = key === undefined ? "GITHUB_TOKEN" : `GITHUB_TOKEN_${key}`;
  const lookup = { kind: "token", token: "t", envName, baseEnvName: "GITHUB_TOKEN" } as const;
  const settings = { userCredentials: [] as CredentialRule[], userHosts: new Set<string>() };
  expect(needsConfirmation(github(path), lookup, settings)).toBe(false);
});

test.prop([
  fc.stringMatching(/^[A-Z0-9_]{1,32}$/),
  fc.stringMatching(/^[A-Z0-9_]{1,32}$/),
  pathArb,
])("key が違えば別の組になり、キーの文字列にパスとクエリが入らない", (a, b, path) => {
  fc.pre(a !== b);
  const s = github(path);
  const make = (k: string) =>
    destinationOf(s, {
      kind: "token",
      token: "t",
      envName: `GITHUB_TOKEN_${k}`,
      baseEnvName: "GITHUB_TOKEN",
    });
  expect(destinationKey(make(a))).not.toBe(destinationKey(make(b)));
  expect(destinationKey(make(a))).not.toContain(path);
  expect(destinationKey(make(a))).not.toContain("?");
});
