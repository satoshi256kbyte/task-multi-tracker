import { fc, test } from "@fast-check/vitest";
import { describe, expect } from "vitest";
import {
  findCredentialRule,
  mergeCredentials,
  readSettings,
  type ConfigReader,
  type CredentialRule,
} from "../../src/config/settings";

const prefix = fc.constantFrom(
  "https://a.example/",
  "https://a.example/org/",
  "https://a.example/org/repo/",
  "https://b.example/",
);
const rules = fc
  .uniqueArray(fc.record({ urlPrefix: prefix, tokenEnv: fc.constantFrom("T1", "T2", "T3") }), {
    selector: (r) => r.urlPrefix,
    maxLength: 4,
  })
  .map((rows): CredentialRule[] => rows);

function reader(globalValue: unknown, workspaceValue: unknown): ConfigReader {
  return {
    inspect: (section) => (section === "credentials" ? { globalValue, workspaceValue } : undefined),
  };
}

describe("credentials の足し合わせ(FR-008)", () => {
  test.prop([rules, rules])("同じ urlPrefix はワークスペースの行が勝つ", (user, ws) => {
    const merged = mergeCredentials(user, ws);
    for (const rule of ws) expect(merged).toContainEqual(rule);
    for (const rule of user) {
      if (!ws.some((w) => w.urlPrefix === rule.urlPrefix)) expect(merged).toContainEqual(rule);
    }
    expect(new Set(merged.map((r) => r.urlPrefix)).size).toBe(merged.length);
  });

  test.prop([rules, rules, fc.constantFrom("https://a.example/org/repo", "https://b.example/x")])(
    "一番長い urlPrefix が勝ち、行の並びによらない",
    (user, ws, url) => {
      const merged = mergeCredentials(user, ws);
      const a = findCredentialRule(url, merged);
      const b = findCredentialRule(url, [...merged].reverse());
      expect(a).toEqual(b);
    },
  );

  test.prop([rules])("ユーザーだけ、ワークスペースだけは、そのまま", (rows) => {
    expect(mergeCredentials(rows, [])).toEqual(rows);
    expect(mergeCredentials([], rows)).toEqual(rows);
  });
});

describe("制限モード(SC-003)", () => {
  test.prop([rules, rules])("信頼していなければ、結果はユーザーの設定だけで決まる", (user, ws) => {
    const withWs = readSettings(reader(user, ws), false);
    const without = readSettings(reader(user, undefined), false);
    expect(withWs).toEqual(without);
  });
});
