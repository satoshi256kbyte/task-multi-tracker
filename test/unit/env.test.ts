import { describe, expect, it } from "vitest";
import { lookupToken } from "../../src/config/env";
import type { CredentialRule, ResolvedSource } from "../../src/config/settings";

function source(service: ResolvedSource["service"], url: string): ResolvedSource {
  const u = new URL(url);
  return { key: `${service}:${u.host}${u.pathname}`, service, host: u.host, url, label: "x" };
}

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
    expect(lookupToken(source("github", "https://github.com/client-a/repo"), rules, env)).toEqual({
      kind: "token",
      token: "tok-a",
    });
  });

  it("urlPrefix が一番長い行を使う", () => {
    const env = { GITHUB_TOKEN_CLIENT_A: "tok-a", GITHUB_TOKEN_SPECIAL: "tok-s" };
    expect(
      lookupToken(source("github", "https://github.com/client-a/special/repo"), rules, env),
    ).toEqual({ kind: "token", token: "tok-s" });
  });

  it("行に合わない取得元には、ホストのデフォルトの環境変数だけを使う", () => {
    const env = { GITHUB_TOKEN: "g", GITLAB_TOKEN: "l", BACKLOG_API_KEY: "b" };
    expect(lookupToken(source("github", "https://github.com/o/r"), rules, env)).toEqual({
      kind: "token",
      token: "g",
    });
    expect(lookupToken(source("gitlab", "https://gitlab.com/o/r"), rules, env)).toEqual({
      kind: "token",
      token: "l",
    });
    expect(lookupToken(source("backlog", "https://a.backlog.com/projects/P"), rules, env)).toEqual({
      kind: "token",
      token: "b",
    });
    expect(lookupToken(source("backlog", "https://a.backlog.jp/projects/P"), rules, env)).toEqual({
      kind: "token",
      token: "b",
    });
  });

  it("urlPrefix に合う取得元のトークンを、合わない取得元に送らない", () => {
    const env = { BACKLOG_API_KEY_OTHER: "other", BACKLOG_API_KEY: "default" };
    expect(
      lookupToken(source("backlog", "https://other.backlog.jp/projects/P"), rules, env),
    ).toEqual({
      kind: "token",
      token: "other",
    });
    // デフォルトの BACKLOG_API_KEY は、行にないスペースにだけ使う
    expect(
      lookupToken(source("backlog", "https://mine.backlog.jp/projects/P"), rules, env),
    ).toEqual({
      kind: "token",
      token: "default",
    });
  });

  it("デフォルトも行もないホストでは、設定が足りないことを返す", () => {
    expect(
      lookupToken(source("gitlab", "https://git.unknown.example/o/r"), rules, {
        GITLAB_TOKEN: "l",
      }),
    ).toEqual({ kind: "noRule" });
    // デフォルトのホストでも、サービスが違えばデフォルトを使わない
    expect(
      lookupToken(source("gitlab", "https://github.com/o/r"), [], { GITHUB_TOKEN: "g" }),
    ).toEqual({ kind: "noRule" });
  });

  it("環境変数がないときは、どの環境変数かだけを返す。値は返さない", () => {
    const result = lookupToken(source("github", "https://github.com/client-a/repo"), rules, {
      GITHUB_TOKEN: "other-secret",
    });
    expect(result).toEqual({ kind: "missing", envName: "GITHUB_TOKEN_CLIENT_A" });
    expect(JSON.stringify(result)).not.toContain("other-secret");
  });

  it("空の環境変数は、ないものとして扱う", () => {
    expect(
      lookupToken(source("gitlab", "https://gitlab.example.co.jp/c/a"), rules, {
        GITLAB_TOKEN_EXAMPLE: "",
      }),
    ).toEqual({ kind: "missing", envName: "GITLAB_TOKEN_EXAMPLE" });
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
      expect(lookupToken(source("gitlab", "https://git.unknown.example/o/r"), [rule])).toEqual({
        kind: "token",
        token: "from-process",
      });
    } finally {
      Reflect.deleteProperty(process.env, name);
    }
  });
});
