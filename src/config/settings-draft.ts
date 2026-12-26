// 設定の画面の下書きの検査と変換。検査は、設定のファイルから読むときと同じ部品を使う(FR-003、FR-010、FR-012)。
// 読むときより厳しいのは、担当者の `name` の重なりだけ(FR-023)。
import * as os from "node:os";
import { normalizeKey } from "../core/assignee";
import { MAX_ITEMS, MAX_ROWS, MAX_STRING } from "../core/settings-messages";
import type {
  CredentialRow,
  MemberRow,
  ProjectRow,
  SettingsDraft,
  SettingsIssue,
  SettingsName,
  SourceRow,
} from "../core/settings-messages";
import {
  PROJECT_KEY,
  cleanPath,
  defaultServiceForHostname,
  findCredentialRule,
  mergeCredentials,
  parseAllowedUrl,
  parseCredentialRule,
  parseSource,
} from "./settings";
import type { CredentialRule, CsvLocation } from "./settings";

const SERVICE_VALUES = ["", "backlog", "github", "gitlab"];
const ENV_NAME = /^[A-Z0-9_]+$/;

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 設定の値に直す形の1行。空の項目は省く */
function sourceValue(row: SourceRow): string | Record<string, string> {
  if (row.startField === "" && row.dueField === "" && row.csv === "") return row.url;
  const out: Record<string, string> = { url: row.url };
  if (row.startField !== "") out["startField"] = row.startField;
  if (row.dueField !== "") out["dueField"] = row.dueField;
  if (row.csv !== "") out["csv"] = row.csv;
  return out;
}

function credentialValue(row: CredentialRow): Record<string, string> {
  const out: Record<string, string> = { urlPrefix: row.urlPrefix };
  if (row.service !== "") out["service"] = row.service;
  out["tokenEnv"] = row.tokenEnv;
  return out;
}

/** 検査に通った下書きを、設定の値にする。中身が空の設定は undefined(その保存先から消す。FR-010) */
export function draftToSettings(draft: SettingsDraft): Record<SettingsName, unknown[] | undefined> {
  const orUndefined = <T>(rows: T[]): T[] | undefined => (rows.length === 0 ? undefined : rows);
  return {
    projects: orUndefined(
      draft.projects.map((row) => {
        const out: Record<string, unknown> = { name: row.name };
        if (row.key !== "") out["key"] = row.key;
        out["sources"] = row.sources.map(sourceValue);
        return out;
      }),
    ),
    credentials: orUndefined(draft.credentials.map(credentialValue)),
    members: orUndefined(
      draft.members.map((row) => ({ name: row.name, accounts: [...row.accounts] })),
    ),
  };
}

function nameLength(name: string): boolean {
  return name.length >= 1 && name.length <= 100;
}

function credentialRules(rows: readonly CredentialRow[]): CredentialRule[] {
  return rows.flatMap((row) => {
    const rule =
      isString(row.urlPrefix) && isString(row.tokenEnv)
        ? parseCredentialRule(credentialValue(row))
        : null;
    return rule === null ? [] : [rule];
  });
}

function sourceKind(
  row: SourceRow,
  rules: readonly CredentialRule[],
  location: CsvLocation,
): "url-shape" | "service-required" | "csv-place" | null {
  if (parseSource(sourceValue(row), rules, location) !== null) return null;
  // csv を外せば通るなら、違うのは CSV の場所(Backlog 以外の URL を含む)
  if (row.csv !== "" && parseSource(sourceValue({ ...row, csv: "" }), rules) !== null) {
    return "csv-place";
  }
  const url = parseAllowedUrl(row.url);
  const segments = url === null ? null : cleanPath(url.pathname);
  if (url === null || segments === null) return "url-shape";
  const cleanUrl = `${url.protocol}//${url.host}/${segments.join("/")}`;
  const service =
    findCredentialRule(cleanUrl, rules)?.service ?? defaultServiceForHostname(url.hostname);
  return service === null ? "service-required" : "url-shape";
}

function validateProjects(
  rows: readonly ProjectRow[],
  rules: readonly CredentialRule[],
  location: CsvLocation,
  out: SettingsIssue[],
): void {
  const names = new Set<string>();
  const keys = new Set<string>();
  rows.forEach((row, i) => {
    const at = `projects[${String(i)}]`;
    if (!isRecord(row)) {
      out.push({ path: at, kind: "shape" });
      return;
    }
    if (!isString(row.name)) out.push({ path: `${at}.name`, kind: "shape" });
    else if (!nameLength(row.name)) out.push({ path: `${at}.name`, kind: "name-length" });
    else if (names.has(row.name)) out.push({ path: `${at}.name`, kind: "name-duplicate" });
    else names.add(row.name);

    if (!isString(row.key)) out.push({ path: `${at}.key`, kind: "shape" });
    else if (row.key !== "") {
      if (!PROJECT_KEY.test(row.key)) out.push({ path: `${at}.key`, kind: "key-format" });
      else if (keys.has(row.key)) out.push({ path: `${at}.key`, kind: "key-duplicate" });
      else keys.add(row.key);
    }

    if (!Array.isArray(row.sources)) {
      out.push({ path: `${at}.sources`, kind: "shape" });
      return;
    }
    if (row.sources.length === 0) out.push({ path: `${at}.sources`, kind: "sources-empty" });
    row.sources.forEach((source, j) => {
      const sourceAt = `${at}.sources[${String(j)}]`;
      if (
        !isRecord(source) ||
        ![source.url, source.startField, source.dueField, source.csv].every(isString)
      ) {
        out.push({ path: sourceAt, kind: "shape" });
        return;
      }
      const kind = sourceKind(source, rules, location);
      if (kind === "csv-place") out.push({ path: `${sourceAt}.csv`, kind });
      else if (kind !== null) out.push({ path: sourceAt, kind });
    });
  });
}

function validateCredentials(rows: readonly CredentialRow[], out: SettingsIssue[]): void {
  const seen = new Set<string>();
  rows.forEach((row, i) => {
    const at = `credentials[${String(i)}]`;
    if (!isRecord(row) || ![row.urlPrefix, row.service, row.tokenEnv].every(isString)) {
      out.push({ path: at, kind: "shape" });
      return;
    }
    if (!SERVICE_VALUES.includes(row.service)) {
      out.push({ path: `${at}.service`, kind: "service-unknown" });
    }
    const prefixOnly = parseCredentialRule({ urlPrefix: row.urlPrefix, tokenEnv: "X" });
    if (prefixOnly === null) out.push({ path: `${at}.urlPrefix`, kind: "prefix-format" });
    else if (seen.has(prefixOnly.urlPrefix)) {
      out.push({ path: `${at}.urlPrefix`, kind: "prefix-duplicate" });
    } else seen.add(prefixOnly.urlPrefix);
    if (!ENV_NAME.test(row.tokenEnv)) out.push({ path: `${at}.tokenEnv`, kind: "env-format" });
  });
}

function validateMembers(rows: readonly MemberRow[], out: SettingsIssue[]): void {
  const names = new Set<string>();
  rows.forEach((row, i) => {
    const at = `members[${String(i)}]`;
    if (!isRecord(row)) {
      out.push({ path: at, kind: "shape" });
      return;
    }
    if (!isString(row.name)) out.push({ path: `${at}.name`, kind: "shape" });
    else if (!nameLength(row.name)) out.push({ path: `${at}.name`, kind: "name-length" });
    else if (names.has(row.name)) out.push({ path: `${at}.name`, kind: "name-duplicate" });
    else names.add(row.name);

    if (!Array.isArray(row.accounts)) {
      out.push({ path: `${at}.accounts`, kind: "shape" });
      return;
    }
    if (row.accounts.length === 0) out.push({ path: `${at}.accounts`, kind: "accounts-empty" });
    row.accounts.forEach((account, j) => {
      const accountAt = `${at}.accounts[${String(j)}]`;
      if (!isString(account)) out.push({ path: accountAt, kind: "shape" });
      else if (normalizeKey(account) === "") out.push({ path: accountAt, kind: "account-blank" });
    });
  });
}

/** 下書きを検査する。理由は場所と違いの種類だけで、値は入れない(FR-011) */
/**
 * `userRules` は、フォルダーに保存するときのユーザーの設定の割り当て。
 * 読むときと同じく足し合わせ、同じ URL の頭ならフォルダーの行を使う(docs/データ構造.md)
 */
export function validateDraft(
  draft: SettingsDraft,
  userRules: readonly CredentialRule[] = [],
  location: CsvLocation = { origin: "user", home: os.homedir() },
): SettingsIssue[] {
  const out: SettingsIssue[] = [];
  const rules = mergeCredentials(
    userRules,
    credentialRules(Array.isArray(draft.credentials) ? draft.credentials : []),
  );
  validateProjects(Array.isArray(draft.projects) ? draft.projects : [], rules, location, out);
  validateCredentials(Array.isArray(draft.credentials) ? draft.credentials : [], out);
  validateMembers(Array.isArray(draft.members) ? draft.members : [], out);
  return out;
}

export interface LoadedDraft {
  draft: SettingsDraft;
  loadIssues: SettingsIssue[];
  /** 配列でなかった設定の名前 */
  shapeNotice: SettingsName[];
  /** 上限を超えて、表に出していない */
  oversize: boolean;
}

/** URL のクエリとユーザー情報を `***` にする(形の違う行だけ。FR-025) */
function maskUrl(text: string): string {
  return text
    .replace(/^([A-Za-z][A-Za-z0-9+.-]*:\/\/)[^/?#@]*@/, "$1***@")
    .replace(/\?[^#]*/, "?***");
}

function text(value: unknown, at: string, issues: SettingsIssue[]): string {
  if (value === undefined) return "";
  if (typeof value === "string") return value;
  issues.push({ path: at, kind: "shape" });
  return JSON.stringify(value);
}

function loadSource(raw: unknown, at: string, issues: SettingsIssue[]): SourceRow {
  if (typeof raw === "string") return { url: raw, startField: "", dueField: "", csv: "" };
  if (isRecord(raw)) {
    return {
      url: text(raw["url"], at, issues),
      startField: text(raw["startField"], at, issues),
      dueField: text(raw["dueField"], at, issues),
      csv: text(raw["csv"], at, issues),
    };
  }
  issues.push({ path: at, kind: "shape" });
  return { url: JSON.stringify(raw), startField: "", dueField: "", csv: "" };
}

function loadProject(raw: unknown, i: number, issues: SettingsIssue[]): ProjectRow {
  const at = `projects[${String(i)}]`;
  if (!isRecord(raw)) {
    issues.push({ path: at, kind: "shape" });
    return { name: "", key: "", sources: [] };
  }
  const rawSources = raw["sources"];
  let sources: SourceRow[] = [];
  if (Array.isArray(rawSources)) {
    sources = (rawSources as unknown[]).map((s, j) =>
      loadSource(s, `${at}.sources[${String(j)}]`, issues),
    );
  } else if (rawSources !== undefined) issues.push({ path: `${at}.sources`, kind: "shape" });
  return {
    name: text(raw["name"], `${at}.name`, issues),
    key: text(raw["key"], `${at}.key`, issues),
    sources,
  };
}

function loadCredential(raw: unknown, i: number, issues: SettingsIssue[]): CredentialRow {
  const at = `credentials[${String(i)}]`;
  if (!isRecord(raw)) {
    issues.push({ path: at, kind: "shape" });
    return { urlPrefix: "", service: "", tokenEnv: "" };
  }
  return {
    urlPrefix: text(raw["urlPrefix"], `${at}.urlPrefix`, issues),
    service: text(raw["service"], `${at}.service`, issues),
    tokenEnv: text(raw["tokenEnv"], `${at}.tokenEnv`, issues),
  };
}

function loadMember(raw: unknown, i: number, issues: SettingsIssue[]): MemberRow {
  const at = `members[${String(i)}]`;
  if (!isRecord(raw)) {
    issues.push({ path: at, kind: "shape" });
    return { name: "", accounts: [] };
  }
  const rawAccounts = raw["accounts"];
  let accounts: string[] = [];
  if (Array.isArray(rawAccounts)) {
    accounts = (rawAccounts as unknown[]).map((a, j) =>
      text(a, `${at}.accounts[${String(j)}]`, issues),
    );
  } else if (rawAccounts !== undefined) issues.push({ path: `${at}.accounts`, kind: "shape" });
  return { name: text(raw["name"], `${at}.name`, issues), accounts };
}

function tooBig(raw: Record<SettingsName, unknown>): boolean {
  const long = (value: unknown): boolean => typeof value === "string" && value.length > MAX_STRING;
  const rows = (value: unknown): unknown[] => (Array.isArray(value) ? (value as unknown[]) : []);
  const items = (row: unknown, name: string): unknown[] => (isRecord(row) ? rows(row[name]) : []);
  if (
    rows(raw.projects).length > MAX_ROWS ||
    rows(raw.credentials).length > MAX_ROWS ||
    rows(raw.members).length > MAX_ROWS
  ) {
    return true;
  }
  return (
    rows(raw.projects).some((p) => {
      const sources = items(p, "sources");
      return (
        sources.length > MAX_ITEMS ||
        (isRecord(p) && long(p["name"])) ||
        sources.some((s) => long(s) || (isRecord(s) && Object.values(s).some(long)))
      );
    }) ||
    rows(raw.credentials).some((c) => isRecord(c) && Object.values(c).some(long)) ||
    rows(raw.members).some((m) => {
      const accounts = items(m, "accounts");
      return accounts.length > MAX_ITEMS || (isRecord(m) && long(m["name"])) || accounts.some(long);
    })
  );
}

/**
 * 設定の値を下書きにする。形の違う行は捨てず、文字列の項目はそのまま、文字列でない項目は JSON.stringify して入れる(FR-025)。
 * 場所と違いの種類は `loadIssues` に入れる。
 */
export function draftFromSettings(
  raw: Record<SettingsName, unknown>,
  location: CsvLocation = { origin: "user", home: os.homedir() },
): LoadedDraft {
  const shapeNotice: SettingsName[] = [];
  const emptyDraft: SettingsDraft = { projects: [], credentials: [], members: [] };
  for (const name of ["projects", "credentials", "members"] as const) {
    if (raw[name] !== undefined && !Array.isArray(raw[name])) shapeNotice.push(name);
  }
  if (tooBig(raw)) return { draft: emptyDraft, loadIssues: [], shapeNotice, oversize: true };

  const shape: SettingsIssue[] = [];
  const rows = (value: unknown): unknown[] => (Array.isArray(value) ? (value as unknown[]) : []);
  const draft: SettingsDraft = {
    projects: rows(raw.projects).map((row, i) => loadProject(row, i, shape)),
    credentials: rows(raw.credentials).map((row, i) => loadCredential(row, i, shape)),
    members: rows(raw.members).map((row, i) => loadMember(row, i, shape)),
  };
  const loadIssues = [...shape];
  for (const issue of validateDraft(draft, [], location)) {
    if (!loadIssues.some((x) => x.path === issue.path && x.kind === issue.kind))
      loadIssues.push(issue);
  }

  const bad = (path: string): boolean =>
    loadIssues.some((x) => x.path === path || x.path.startsWith(`${path}.`));
  return {
    draft: {
      projects: draft.projects.map((p, i) => ({
        ...p,
        sources: p.sources.map((s, j) =>
          bad(`projects[${String(i)}].sources[${String(j)}]`) ? { ...s, url: maskUrl(s.url) } : s,
        ),
      })),
      credentials: draft.credentials.map((c, i) =>
        bad(`credentials[${String(i)}].urlPrefix`) || bad(`credentials[${String(i)}]`)
          ? { ...c, urlPrefix: maskUrl(c.urlPrefix) }
          : c,
      ),
      members: draft.members,
    },
    loadIssues,
    shapeNotice,
    oversize: false,
  };
}
