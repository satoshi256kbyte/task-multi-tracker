// トークンを送る「ホストと環境変数の名前の組」の確かめ(FR-012〜FR-014、research R-07)。VS Code に依存しない。
// 文には名前とホストだけを入れ、トークンの値、URL のパスとクエリは入れない。
import type { TokenLookup } from "../config/env";
import { findCredentialRule } from "../config/settings";
import type { CredentialRule, ResolvedSource } from "../config/settings";

export interface Destination {
  host: string;
  /** 実際に送る環境変数の名前(`_<キー>` 付きなら付いたまま) */
  envName: string;
}

export interface DestinationSettings {
  /** ユーザーの設定だけの `credentials` の行 */
  userCredentials: readonly CredentialRule[];
  /** ユーザーの設定の `projects` にある取得元のホスト */
  userHosts: ReadonlySet<string>;
}

type TokenFound = Extract<TokenLookup, { kind: "token" }>;

/** `host` はポート付きで、punycode 化済み */
export function destinationOf(
  source: Pick<ResolvedSource, "url">,
  lookup: TokenFound,
): Destination {
  return { host: new URL(source.url).host, envName: lookup.envName };
}

export function destinationKey(d: Destination): string {
  return `${d.host}|${d.envName}`;
}

const FIXED_DEFAULTS: ReadonlyMap<string, string> = new Map([
  ["github.com", "GITHUB_TOKEN"],
  ["gitlab.com", "GITLAB_TOKEN"],
]);
const WILDCARD_DEFAULT_ENV = "BACKLOG_API_KEY";

function isBacklogWildcardHost(host: string): boolean {
  const hostname = host.split(":")[0] ?? host;
  return hostname.endsWith(".backlog.com") || hostname.endsWith(".backlog.jp");
}

/** 利用者が選んだ送り先(ユーザーの設定とデフォルト)に当てはまらないとき true。トークンがなければ false */
export function needsConfirmation(
  source: Pick<ResolvedSource, "url">,
  lookup: TokenLookup,
  settings: DestinationSettings,
): boolean {
  if (lookup.kind !== "token") return false;
  const { host } = destinationOf(source, lookup);
  const base = lookup.baseEnvName;
  const rule = findCredentialRule(source.url, settings.userCredentials);
  if (rule !== null && rule.tokenEnv === base) return false;
  if (FIXED_DEFAULTS.get(host) === base) return false;
  if (isBacklogWildcardHost(host) && base === WILDCARD_DEFAULT_ENV && settings.userHosts.has(host))
    return false;
  return true;
}

/** ホストは253文字まで。超えたものはダイアログに出せないので聞かない */
export function isDisplayable(d: Destination): boolean {
  return d.host.length <= 253;
}

export function confirmText(d: Destination): string {
  return `このフォルダーの設定は、環境変数 ${d.envName} のトークンを ${d.host} に送ります。送りますか`;
}

/** 送らなかったことの通知。取得元の表示名を並べる。値は入れない */
export function declinedNote(
  projectName: string,
  d: Destination,
  labels: readonly string[],
): string {
  return `${projectName}: ${labels.join("、")}: 環境変数 ${d.envName} のトークンを ${d.host} に送らなかったため、取得していません`;
}
