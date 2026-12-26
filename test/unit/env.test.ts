import { describe, expect, it } from "vitest";
import { hasValue, lookupToken as lookupWithKey } from "../../src/config/env";
import type { CredentialRule, ResolvedSource } from "../../src/config/settings";

function source(service: ResolvedSource["service"], url: string): ResolvedSource {
  const u = new URL(url);
  const sourceId = `${service}:${u.host}${u.pathname}`;
  return { sourceId, key: sourceId, service, host: u.host, url, label: "x" };
}

const lookup = (
  s: ResolvedSource,
  r: readonly CredentialRule[],
  env?: Readonly<Record<string, string | undefined>>,
) => lookupWithKey(s, r, undefined, env);

const rules: CredentialRule[] = [
  { urlPrefix: "https://other.backlog.jp/", tokenEnv: "BACKLOG_API_KEY_OTHER" },
  { urlPrefix: "https://github.com/client-a/", tokenEnv: "GITHUB_TOKEN_CLIENT_A" },
  { urlPrefix: "https://github.com/client-a/special/", tokenEnv: "GITHUB_TOKEN_SPECIAL" },
  {
    urlPrefix: "https://gitlab.example.co.jp/",
    service: "gitlab",
    tokenEnv: "GITLAB_TOKEN_EXAMPLE",
  },
];

describe("lookupToken(FR-014、FR-020)", () => {
  it("urlPrefix に合う取得元には、その行の環境変数のトークンを返す", () => {
    const env = { GITHUB_TOKEN_CLIENT_A: "tok-a", GITHUB_TOKEN: "tok-default" };
    expect(lookup(source("github", "https://github.com/client-a/repo"), rules, env)).toEqual({
      kind: "token",
      token: "tok-a",
      envName: "GITHUB_TOKEN_CLIENT_A",
      baseEnvName: "GITHUB_TOKEN_CLIENT_A",
    });
  });

  it("urlPrefix が一番長い行を使う", () => {
    const env = { GITHUB_TOKEN_CLIENT_A: "tok-a", GITHUB_TOKEN_SPECIAL: "tok-s" };
    expect(
      lookup(source("github", "https://github.com/client-a/special/repo"), rules, env),
    ).toEqual({
      kind: "token",
      token: "tok-s",
      envName: "GITHUB_TOKEN_SPECIAL",
      baseEnvName: "GITHUB_TOKEN_SPECIAL",
    });
  });

  it("行に合わない取得元には、ホストのデフォルトの環境変数だけを使う", () => {
    const env = { GITHUB_TOKEN: "g", GITLAB_TOKEN: "l", BACKLOG_API_KEY: "b" };
    expect(lookup(source("github", "https://github.com/o/r"), rules, env)).toEqual({
      kind: "token",
      token: "g",
      envName: "GITHUB_TOKEN",
      baseEnvName: "GITHUB_TOKEN",
    });
    expect(lookup(source("gitlab", "https://gitlab.com/o/r"), rules, env)).toEqual({
      kind: "token",
      token: "l",
      envName: "GITLAB_TOKEN",
      baseEnvName: "GITLAB_TOKEN",
    });
    expect(lookup(source("backlog", "https://a.backlog.com/projects/P"), rules, env)).toEqual({
      kind: "token",
      token: "b",
      envName: "BACKLOG_API_KEY",
      baseEnvName: "BACKLOG_API_KEY",
    });
    expect(lookup(source("backlog", "https://a.backlog.jp/projects/P"), rules, env)).toEqual({
      kind: "token",
      token: "b",
      envName: "BACKLOG_API_KEY",
      baseEnvName: "BACKLOG_API_KEY",
    });
  });

  it("urlPrefix に合う取得元のトークンを、合わない取得元に送らない", () => {
    const env = { BACKLOG_API_KEY_OTHER: "other", BACKLOG_API_KEY: "default" };
    expect(lookup(source("backlog", "https://other.backlog.jp/projects/P"), rules, env)).toEqual({
      kind: "token",
      token: "other",
      envName: "BACKLOG_API_KEY_OTHER",
      baseEnvName: "BACKLOG_API_KEY_OTHER",
    });
    // デフォルトの BACKLOG_API_KEY は、行にないスペースにだけ使う
    expect(lookup(source("backlog", "https://mine.backlog.jp/projects/P"), rules, env)).toEqual({
      kind: "token",
      token: "default",
      envName: "BACKLOG_API_KEY",
      baseEnvName: "BACKLOG_API_KEY",
    });
  });

  it("デフォルトも行もないホストでは、設定が足りないことを返す", () => {
    expect(
      lookup(source("gitlab", "https://git.unknown.example/o/r"), rules, {
        GITLAB_TOKEN: "l",
      }),
    ).toEqual({ kind: "noRule" });
    // デフォルトのホストでも、サービスが違えばデフォルトを使わない
    expect(lookup(source("gitlab", "https://github.com/o/r"), [], { GITHUB_TOKEN: "g" })).toEqual({
      kind: "noRule",
    });
  });

  it("環境変数がないときは、どの環境変数かだけを返す。値は返さない", () => {
    const result = lookup(source("github", "https://github.com/client-a/repo"), rules, {
      GITHUB_TOKEN: "other-secret",
    });
    expect(result).toEqual({ kind: "missing", envNames: ["GITHUB_TOKEN_CLIENT_A"] });
    expect(JSON.stringify(result)).not.toContain("other-secret");
  });

  it("空の環境変数は、ないものとして扱う", () => {
    expect(
      lookup(source("gitlab", "https://gitlab.example.co.jp/c/a"), rules, {
        GITLAB_TOKEN_EXAMPLE: "",
      }),
    ).toEqual({ kind: "missing", envNames: ["GITLAB_TOKEN_EXAMPLE"] });
  });

  it("env を渡さなければ、process.env を読む", () => {
    const name = "TMT_TEST_TOKEN_FROM_PROCESS";
    process.env[name] = "from-process";
    try {
      const rule: CredentialRule = {
        urlPrefix: "https://git.unknown.example/",
        service: "gitlab",
        tokenEnv: name,
      };
      expect(lookup(source("gitlab", "https://git.unknown.example/o/r"), [rule])).toEqual({
        kind: "token",
        token: "from-process",
        envName: "TMT_TEST_TOKEN_FROM_PROCESS",
        baseEnvName: "TMT_TEST_TOKEN_FROM_PROCESS",
      });
    } finally {
      Reflect.deleteProperty(process.env, name);
    }
  });
});

describe("lookupToken と案件のキー(FR-001〜FR-004)", () => {
  const gh = source("github", "https://github.com/o/r");

  it("key があれば _<キー> 付きを先に使い、元の名前を baseEnvName に持つ", () => {
    const env = { GITHUB_TOKEN_ACME: "acme", GITHUB_TOKEN: "common" };
    expect(lookupWithKey(gh, [], "ACME", env)).toEqual({
      kind: "token",
      token: "acme",
      envName: "GITHUB_TOKEN_ACME",
      baseEnvName: "GITHUB_TOKEN",
    });
  });

  it("_<キー> 付きがなければ元の名前を使う。空の文字列もないものとして飛ばす", () => {
    const expected = {
      kind: "token",
      token: "common",
      envName: "GITHUB_TOKEN",
      baseEnvName: "GITHUB_TOKEN",
    };
    expect(lookupWithKey(gh, [], "ACME", { GITHUB_TOKEN: "common" })).toEqual(expected);
    expect(
      lookupWithKey(gh, [], "ACME", { GITHUB_TOKEN_ACME: "", GITHUB_TOKEN: "common" }),
    ).toEqual(expected);
  });

  it("key がなければ _ 付きを探さない", () => {
    expect(lookupWithKey(gh, [], undefined, { GITHUB_TOKEN_ACME: "acme" })).toEqual({
      kind: "missing",
      envNames: ["GITHUB_TOKEN"],
    });
  });

  it("両方なければ、探した名前の並びだけを返す。値は持たない", () => {
    const result = lookupWithKey(gh, [], "ACME", { OTHER: "secret-value" });
    expect(result).toEqual({ kind: "missing", envNames: ["GITHUB_TOKEN_ACME", "GITHUB_TOKEN"] });
    expect(JSON.stringify(result)).not.toContain("secret-value");
  });

  it("credentials の tokenEnv にも _<キー> を付ける", () => {
    const backlog = source("backlog", "https://other.backlog.jp/projects/P");
    expect(lookupWithKey(backlog, rules, "ACME", { BACKLOG_API_KEY_OTHER_ACME: "x" })).toEqual({
      kind: "token",
      token: "x",
      envName: "BACKLOG_API_KEY_OTHER_ACME",
      baseEnvName: "BACKLOG_API_KEY_OTHER",
    });
  });

  it("行もデフォルトもなければ key があっても noRule", () => {
    const unknown = source("gitlab", "https://git.unknown.example/o/r");
    expect(lookupWithKey(unknown, [], "ACME", { GITLAB_TOKEN_ACME: "x" })).toEqual({
      kind: "noRule",
    });
  });
});

describe("hasValue(FR-013)", () => {
  it("値があれば真、未設定と空文字は偽", () => {
    expect(hasValue("A", { A: "x" })).toBe(true);
    expect(hasValue("A", { A: "" })).toBe(false);
    expect(hasValue("A", {})).toBe(false);
  });
});
