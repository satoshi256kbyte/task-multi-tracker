import { describe, expect, it } from "vitest";
import type { CredentialRule, ResolvedSource } from "../../src/config/settings";
import {
  confirmText,
  declinedNote,
  destinationKey,
  destinationOf,
  isDisplayable,
  needsConfirmation,
} from "../../src/core/destinations";

function source(service: ResolvedSource["service"], url: string): ResolvedSource {
  const u = new URL(url);
  const sourceId = `${service}:${u.host}${u.pathname}`;
  return { sourceId, key: sourceId, service, host: u.host, url, label: "x" };
}

const token = (envName: string, baseEnvName = envName) => ({
  kind: "token" as const,
  token: "secret-value",
  envName,
  baseEnvName,
});

const none = { userCredentials: [] as CredentialRule[], userHosts: new Set<string>() };

describe("destinationOf と destinationKey(FR-012、FR-013)", () => {
  it("host はポート付きで、punycode のまま。実際に使った名前を持つ", () => {
    const d = destinationOf(
      source("github", "https://ghe.example:8443/o/r"),
      token("GITHUB_TOKEN_ACME", "GITHUB_TOKEN"),
    );
    expect(d).toEqual({ host: "ghe.example:8443", envName: "GITHUB_TOKEN_ACME" });
    expect(destinationOf(source("github", "https://例え.example/o/r"), token("T")).host).toBe(
      "xn--r8jz45g.example",
    );
  });

  it("キーは <host>|<envName>。パスとクエリは入らない", () => {
    const d = destinationOf(source("github", "https://ghe.example/o/r?x=1"), token("T"));
    expect(destinationKey(d)).toBe("ghe.example|T");
  });
});

describe("needsConfirmation(R-07)", () => {
  it("(6) トークンがないときは要らない", () => {
    const s = source("github", "https://ghe.example/o/r");
    expect(needsConfirmation(s, { kind: "missing", envNames: ["T"] }, none)).toBe(false);
    expect(needsConfirmation(s, { kind: "noRule" }, none)).toBe(false);
  });

  it("(1) ユーザーの credentials の行に合い、元の名前が同じなら要らない", () => {
    const s = source("github", "https://ghe.example/o/r");
    const rule: CredentialRule = { urlPrefix: "https://ghe.example/", tokenEnv: "GHE_TOKEN" };
    const settings = { userCredentials: [rule], userHosts: new Set<string>() };
    expect(needsConfirmation(s, token("GHE_TOKEN"), settings)).toBe(false);
    expect(needsConfirmation(s, token("OTHER_TOKEN"), settings)).toBe(true);
  });

  it("(2) 固定ホストのデフォルトは要らない。名前が違えば要る", () => {
    expect(
      needsConfirmation(source("github", "https://github.com/o/r"), token("GITHUB_TOKEN"), none),
    ).toBe(false);
    expect(
      needsConfirmation(source("gitlab", "https://gitlab.com/g/p"), token("GITLAB_TOKEN"), none),
    ).toBe(false);
    expect(
      needsConfirmation(source("github", "https://github.com/o/r"), token("OTHER"), none),
    ).toBe(true);
  });

  it("(3) ワイルドカードのデフォルトは、ユーザーの projects にあるホストだけ要らない", () => {
    const s = source("backlog", "https://acme.backlog.com/projects/P");
    const known = {
      userCredentials: [] as CredentialRule[],
      userHosts: new Set(["acme.backlog.com"]),
    };
    expect(needsConfirmation(s, token("BACKLOG_API_KEY"), known)).toBe(false);
    expect(needsConfirmation(s, token("BACKLOG_API_KEY"), none)).toBe(true);
  });

  it("(4) ワークスペースの projects だけが決めたホストは要る", () => {
    const s = source("github", "https://ghe.example/o/r");
    expect(needsConfirmation(s, token("GITHUB_TOKEN"), none)).toBe(true);
  });

  it("(5) _<キー> 付きは、元の名前の組が選んだ送り先なら要らない", () => {
    const s = source("github", "https://github.com/o/r");
    expect(needsConfirmation(s, token("GITHUB_TOKEN_ACME", "GITHUB_TOKEN"), none)).toBe(false);
    const ws = source("github", "https://ghe.example/o/r");
    expect(needsConfirmation(ws, token("GITHUB_TOKEN_ACME", "GITHUB_TOKEN"), none)).toBe(true);
  });
});

describe("isDisplayable、confirmText、declinedNote", () => {
  it("253文字までは表示できる", () => {
    expect(isDisplayable({ host: "a".repeat(253), envName: "T" })).toBe(true);
    expect(isDisplayable({ host: "a".repeat(254), envName: "T" })).toBe(false);
  });

  it("確かめの文は名前とホストだけで、値が入らない", () => {
    expect(confirmText({ host: "ghe.example", envName: "GITHUB_TOKEN" })).toBe(
      "このフォルダーの設定は、環境変数 GITHUB_TOKEN のトークンを ghe.example に送ります。送りますか",
    );
  });

  it("送らなかった通知は取得元の名前を並べ、値を含まない", () => {
    const note = declinedNote("案件1", { host: "ghe.example", envName: "GITHUB_TOKEN" }, [
      "org/a",
      "org/b",
    ]);
    expect(note).toContain("案件1");
    expect(note).toContain("org/a、org/b");
    expect(note).toContain("GITHUB_TOKEN");
    expect(note).toContain("ghe.example");
    expect(note).not.toContain("secret-value");
  });
});
