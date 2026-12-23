// process.env を読む唯一の場所(constitution I、docs/セキュリティ.md)。
// 他のモジュールは、ここから受け取ったトークンだけを使う。
import { defaultServiceForHostname, findCredentialRule } from "./settings";
import type { CredentialRule, ResolvedSource } from "./settings";

export type TokenLookup =
  | { kind: "token"; token: string }
  /** 環境変数がない。名前だけを持ち、値は持たない */
  | { kind: "missing"; envName: string }
  /** 当てはまる行もデフォルトもない(設定が足りない) */
  | { kind: "noRule" };

const DEFAULT_TOKEN_ENV = {
  backlog: "BACKLOG_API_KEY",
  github: "GITHUB_TOKEN",
  gitlab: "GITLAB_TOKEN",
} as const;

/**
 * 取得元に送るトークンを選ぶ。`credentials` の urlPrefix に合う行(一番長いもの)の環境変数だけを使う。
 * 行がなければ、デフォルトのホストのデフォルトの環境変数を使う。
 */
export function lookupToken(
  source: Pick<ResolvedSource, "service" | "url">,
  rules: readonly CredentialRule[],
  env: Readonly<Record<string, string | undefined>> = process.env,
): TokenLookup {
  const envName = tokenEnvName(source, rules);
  if (envName === null) return { kind: "noRule" };
  const token = env[envName];
  return token === undefined || token === ""
    ? { kind: "missing", envName }
    : { kind: "token", token };
}

function tokenEnvName(
  source: Pick<ResolvedSource, "service" | "url">,
  rules: readonly CredentialRule[],
): string | null {
  const rule = findCredentialRule(source.url, rules);
  if (rule !== null) return rule.tokenEnv;
  const hostname = new URL(source.url).hostname;
  return defaultServiceForHostname(hostname) === source.service
    ? DEFAULT_TOKEN_ENV[source.service]
    : null;
}
