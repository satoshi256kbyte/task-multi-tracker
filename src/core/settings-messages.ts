// 設定の画面と拡張機能のあいだのメッセージの型と、Webview から届くメッセージの検査(data-model.md)。
// 設定の値、URL のクエリ、ユーザー情報は、検査の結果にも入れない(FR-011)。

export type SettingsTarget = "global" | "workspace";

export interface SourceRow {
  url: string;
  /** 空文字は「なし」 */
  startField: string;
  dueField: string;
  /** Backlog の CSV の場所。空文字は「なし」 */
  csv: string;
}

export interface ProjectRow {
  name: string;
  /** 空文字は「なし」 */
  key: string;
  sources: SourceRow[];
}

export interface CredentialRow {
  urlPrefix: string;
  /** 空文字、backlog、github、gitlab のどれか。ほかの文字は検査で断る */
  service: string;
  tokenEnv: string;
}

export interface MemberRow {
  name: string;
  accounts: string[];
}

export interface SettingsDraft {
  projects: ProjectRow[];
  credentials: CredentialRow[];
  members: MemberRow[];
}

export type SettingsName = keyof SettingsDraft;

export type IssueKind =
  | "shape"
  | "name-length"
  | "name-duplicate"
  | "key-format"
  | "key-duplicate"
  | "sources-empty"
  | "url-shape"
  | "service-required"
  | "csv-place"
  | "service-unknown"
  | "prefix-format"
  | "prefix-duplicate"
  | "env-format"
  | "accounts-empty"
  | "account-blank";

export interface SettingsIssue {
  /** `projects[1].sources[0]` の形。添字は0から */
  path: string;
  kind: IssueKind;
}

/** 受け取る値の上限(research R-06) */
export const MAX_ROWS = 1000;
export const MAX_ITEMS = 1000;
export const MAX_STRING = 4096;

export type SettingsToExtension =
  | { type: "ready" }
  | { type: "load"; target: SettingsTarget }
  | { type: "save"; target: SettingsTarget; draft: SettingsDraft }
  | { type: "draft"; target: SettingsTarget; draft: SettingsDraft };

export type TargetUnavailable = "no-folder" | "untrusted";

export interface SettingsMessage {
  type: "settings";
  target: SettingsTarget;
  /** 選べない保存先と、その理由 */
  targets: { global: true; workspace: true | TargetUnavailable };
  draft: SettingsDraft;
  loadIssues: SettingsIssue[];
  /** 配列でなかった設定の名前 */
  shapeNotice: SettingsName[];
  /** 環境変数の名前 → 値があるか */
  presence: Record<string, boolean>;
  presenceSkipped: boolean;
  /** もう一方の保存先に案件、対応表、トークンの割り当てがあるか */
  other: { projects: boolean; members: boolean; credentials: boolean };
  /** 上限を超えて、表に出していない */
  oversize: boolean;
}

export interface SaveResultMessage {
  type: "saveResult";
  ok: boolean;
  issues: SettingsIssue[];
  /** 書けた設定の名前 */
  written: SettingsName[];
  /** 書き込みの失敗 */
  failed: boolean;
}

export type ExtensionToSettings = SettingsMessage | SaveResultMessage;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.length <= MAX_STRING ? value : null;
}

function list(value: unknown, max: number): unknown[] | null {
  return Array.isArray(value) && value.length <= max ? (value as unknown[]) : null;
}

function mapAll<T>(items: unknown[], convert: (item: unknown) => T | null): T[] | null {
  const out: T[] = [];
  for (const item of items) {
    const converted = convert(item);
    if (converted === null) return null;
    out.push(converted);
  }
  return out;
}

function parseSource(raw: unknown): SourceRow | null {
  if (!isRecord(raw)) return null;
  const url = str(raw["url"]);
  const startField = str(raw["startField"]);
  const dueField = str(raw["dueField"]);
  const csv = str(raw["csv"]);
  return url === null || startField === null || dueField === null || csv === null
    ? null
    : { url, startField, dueField, csv };
}

function parseProject(raw: unknown): ProjectRow | null {
  if (!isRecord(raw)) return null;
  const name = str(raw["name"]);
  const key = str(raw["key"]);
  const sourcesRaw = list(raw["sources"], MAX_ITEMS);
  if (name === null || key === null || sourcesRaw === null) return null;
  const sources = mapAll(sourcesRaw, parseSource);
  return sources === null ? null : { name, key, sources };
}

function parseCredential(raw: unknown): CredentialRow | null {
  if (!isRecord(raw)) return null;
  const urlPrefix = str(raw["urlPrefix"]);
  const service = str(raw["service"]);
  const tokenEnv = str(raw["tokenEnv"]);
  return urlPrefix === null || service === null || tokenEnv === null
    ? null
    : { urlPrefix, service, tokenEnv };
}

function parseMember(raw: unknown): MemberRow | null {
  if (!isRecord(raw)) return null;
  const name = str(raw["name"]);
  const accountsRaw = list(raw["accounts"], MAX_ITEMS);
  if (name === null || accountsRaw === null) return null;
  const accounts = mapAll(accountsRaw, str);
  return accounts === null ? null : { name, accounts };
}

function parseDraft(raw: unknown): SettingsDraft | null {
  if (!isRecord(raw)) return null;
  const projectsRaw = list(raw["projects"], MAX_ROWS);
  const credentialsRaw = list(raw["credentials"], MAX_ROWS);
  const membersRaw = list(raw["members"], MAX_ROWS);
  if (projectsRaw === null || credentialsRaw === null || membersRaw === null) return null;
  const projects = mapAll(projectsRaw, parseProject);
  const credentials = mapAll(credentialsRaw, parseCredential);
  const members = mapAll(membersRaw, parseMember);
  return projects === null || credentials === null || members === null
    ? null
    : { projects, credentials, members };
}

function parseTarget(value: unknown): SettingsTarget | null {
  return value === "global" || value === "workspace" ? value : null;
}

/** Webview から届いたメッセージを、知っている種類と形と大きさだけ通す。ほかは null(FR-016、FR-028) */
export function parseSettingsMessage(raw: unknown): SettingsToExtension | null {
  if (!isRecord(raw)) return null;
  switch (raw["type"]) {
    case "ready":
      return { type: "ready" };
    case "load": {
      const target = parseTarget(raw["target"]);
      return target === null ? null : { type: "load", target };
    }
    case "save":
    case "draft": {
      const target = parseTarget(raw["target"]);
      const draft = parseDraft(raw["draft"]);
      if (target === null || draft === null) return null;
      return { type: raw["type"], target, draft };
    }
    default:
      return null;
  }
}
