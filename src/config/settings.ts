// 設定(projects と credentials)の読み取りと検査。形の正本は docs/データ構造.md。
// 通知の文は、案件名と項目の場所(キーの名前)だけで作る。設定の値は入れない(FR-014、SC-010)。
import * as os from "node:os";
import * as path from "node:path";
import { normalizeKey } from "../core/assignee";
import type { Member } from "../core/assignee";
import type { Service } from "../core/types";

/** `vscode.WorkspaceConfiguration` のうち使う部分。VS Code に依存せずテストできるようにする。 */
export interface ConfigReader {
  inspect(section: string): { globalValue?: unknown; workspaceValue?: unknown } | undefined;
}

export interface CredentialRule {
  /** 正規化済み。`/` で終わる */
  urlPrefix: string;
  service?: Service;
  tokenEnv: string;
}

export interface ResolvedSource {
  /** `<サービス>:<ホスト>/<パス>`。案件のキーを含まない */
  sourceId: string;
  /** 控えの項目のキー。`key` のある案件は `<案件のキー>@<sourceId>`、ない案件は `sourceId` */
  key: string;
  service: Service;
  /** ポートを含むホスト */
  host: string;
  /** クエリと末尾を外した URL */
  url: string;
  label: string;
  startField?: string;
  dueField?: string;
  /** Backlog の CSV の絶対パス。通知、ログ、控え、画面に出さない(FR-012)。なければ API の取得元 */
  csv?: string;
}

/** csv の場所を決めるための、設定の出どころと場所 */
export interface CsvLocation {
  /** projects の値が、ユーザーの設定か、ワークスペースの設定か */
  origin: "user" | "workspace";
  home: string;
  /** ワークスペースの設定の相対パスの基準。なければ相対パスは使えない */
  workspaceFolder?: string;
}

/** readSettings に渡す、場所の決めに要る値 */
export interface PathEnv {
  home: string;
  workspaceFolder?: string;
}

export interface Project {
  name: string;
  /** 案件ごとのトークンを選ぶキー(英大文字、数字、`_` の1〜32文字) */
  key?: string;
  sources: ResolvedSource[];
}

export interface LoadedSettings {
  projects: Project[];
  /** ユーザーの設定とワークスペースの設定を足し合わせた行 */
  credentials: CredentialRule[];
  /** ユーザーの設定だけの行。新しい送り先かどうかの判定に使う */
  userCredentials: CredentialRule[];
  /** ユーザーの設定の projects にある取得元のホスト(ポートを含む) */
  userHosts: ReadonlySet<string>;
  /** 通知する文。案件名とキーの名前だけで作る */
  issues: string[];
}

const SERVICES: readonly string[] = ["backlog", "github", "gitlab"];
export const PROJECT_KEY = /^[A-Z0-9_]{1,32}$/;
const LOCAL_HOSTNAMES = new Set(["127.0.0.1", "localhost"]);

/** ホストから決まるサービス。デフォルトのホストだけ */
export function defaultServiceForHostname(hostname: string): Service | null {
  if (hostname.endsWith(".backlog.com") || hostname.endsWith(".backlog.jp")) return "backlog";
  if (hostname === "github.com") return "github";
  if (hostname === "gitlab.com") return "gitlab";
  return null;
}

type Inspected = { globalValue?: unknown; workspaceValue?: unknown } | undefined;

/** 信頼していてワークスペースの値があればそれだけ、なければユーザーの値(FR-006、FR-010) */
function pick(inspected: Inspected, trusted: boolean): unknown {
  return trusted && inspected?.workspaceValue !== undefined
    ? inspected.workspaceValue
    : inspected?.globalValue;
}

/** 同じ urlPrefix は、ワークスペースの行が勝つ(FR-008) */
export function mergeCredentials(
  user: readonly CredentialRule[],
  workspace: readonly CredentialRule[],
): CredentialRule[] {
  const overridden = new Set(workspace.map((rule) => rule.urlPrefix));
  return [...user.filter((rule) => !overridden.has(rule.urlPrefix)), ...workspace];
}

/**
 * 設定を読む。`trusted` が偽なら、ワークスペースの値は使わない。
 * projects は、ワークスペースの値があればそれだけ、なければユーザーの値。credentials は足し合わせる。
 */
export function readSettings(
  config: ConfigReader,
  trusted: boolean,
  env: PathEnv = { home: os.homedir() },
): LoadedSettings {
  const userCredentials = parseCredentials(config.inspect("credentials")?.globalValue);
  const workspaceCredentials = trusted
    ? parseCredentials(config.inspect("credentials")?.workspaceValue)
    : emptyCredentials();
  const merged: CredentialsResult = {
    rules: mergeCredentials(userCredentials.rules, workspaceCredentials.rules),
    duplicates: new Set([
      ...[...userCredentials.duplicates].filter(
        (urlPrefix) => !workspaceCredentials.rules.some((rule) => rule.urlPrefix === urlPrefix),
      ),
      ...workspaceCredentials.duplicates,
    ]),
    issues: [...userCredentials.issues, ...workspaceCredentials.issues],
  };

  const projectsInspected = config.inspect("projects");
  const fromWorkspace = trusted && projectsInspected?.workspaceValue !== undefined;
  const loaded = parseWith(pick(projectsInspected, trusted), merged, {
    ...env,
    origin: fromWorkspace ? "workspace" : "user",
  });
  const userOnly = parseWith(projectsInspected?.globalValue, userCredentials, {
    ...env,
    origin: "user",
  });
  return {
    ...loaded,
    userCredentials: usableRules(userCredentials),
    userHosts: new Set(userOnly.projects.flatMap((p) => p.sources.map((source) => source.host))),
  };
}

export interface LoadedMembers {
  members: Member[];
  /** 通知する場所の文字列。`members[2].name` の形で、設定の値は入れない */
  issues: string[];
}

/**
 * 対応表は、projects と同じ読み分けで読む(FR-006、FR-010)。
 * 使えない行は捨て、通知は場所だけにする(FR-010)。
 */
export function readMembers(config: ConfigReader, trusted: boolean): LoadedMembers {
  const raw = pick(config.inspect("members"), trusted);
  if (raw === undefined) return { members: [], issues: [] };
  if (!Array.isArray(raw)) return { members: [], issues: ["members"] };

  const members: Member[] = [];
  const issues: string[] = [];
  const names = new Set<string>();
  (raw as unknown[]).forEach((row, index) => {
    const where = `members[${String(index)}]`;
    if (!isRecord(row)) {
      issues.push(where);
      return;
    }
    const { name, accounts } = row;
    if (typeof name !== "string" || name.length < 1 || Array.from(name).length > 100) {
      issues.push(`${where}.name`);
      return;
    }
    if (names.has(name)) {
      issues.push(`${where}.name`);
      return;
    }
    if (!Array.isArray(accounts) || accounts.length === 0) {
      issues.push(`${where}.accounts`);
      return;
    }
    const bad = (accounts as unknown[]).findIndex(
      (account) => typeof account !== "string" || normalizeKey(account) === "",
    );
    if (bad >= 0) {
      issues.push(`${where}.accounts[${String(bad)}]`);
      return;
    }
    names.add(name);
    members.push({ name, accounts: accounts as string[] });
  });
  return { members, issues };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** https:// か、127.0.0.1 と localhost の http:// だけ受け付ける。ユーザー情報は受け付けない */
export function parseAllowedUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const allowed =
    url.protocol === "https:" || (url.protocol === "http:" && LOCAL_HOSTNAMES.has(url.hostname));
  if (!allowed || url.username !== "" || url.password !== "") return null;
  return url;
}

interface CredentialsResult {
  rules: CredentialRule[];
  /** 同じ urlPrefix の行が2つ以上ある urlPrefix */
  duplicates: Set<string>;
  issues: string[];
}

function emptyCredentials(): CredentialsResult {
  return { rules: [], duplicates: new Set(), issues: [] };
}

function parseCredentials(raw: unknown): CredentialsResult {
  const result = emptyCredentials();
  if (raw === undefined) return result;
  if (!Array.isArray(raw)) {
    result.issues.push("credentials の形が違います");
    return result;
  }
  const seen = new Set<string>();
  raw.forEach((row: unknown, index) => {
    const rule = parseCredentialRule(row);
    if (rule === null) {
      result.issues.push(`credentials[${String(index)}] の形が違います`);
      return;
    }
    if (seen.has(rule.urlPrefix)) {
      result.duplicates.add(rule.urlPrefix);
      result.issues.push(
        `credentials の urlPrefix が重なっています(credentials[${String(index)}])`,
      );
    }
    seen.add(rule.urlPrefix);
    result.rules.push(rule);
  });
  return result;
}

export function parseCredentialRule(row: unknown): CredentialRule | null {
  if (!isRecord(row)) return null;
  const { urlPrefix, tokenEnv, service } = row;
  if (typeof urlPrefix !== "string" || !urlPrefix.endsWith("/")) return null;
  if (typeof tokenEnv !== "string" || !/^[A-Z0-9_]+$/.test(tokenEnv)) return null;
  if (service !== undefined && (typeof service !== "string" || !SERVICES.includes(service))) {
    return null;
  }
  const url = parseAllowedUrl(urlPrefix);
  if (url === null || url.search !== "" || url.hash !== "") return null;
  const normalized = `${url.protocol}//${url.host}${url.pathname}`;
  return service === undefined
    ? { urlPrefix: normalized, tokenEnv }
    : { urlPrefix: normalized, tokenEnv, service: service as Service };
}

/** 取得元の URL に合う行のうち、urlPrefix が一番長いもの。決めたのは [データ構造.md] の credentials */
export function findCredentialRule(
  sourceUrl: string,
  rules: readonly CredentialRule[],
): CredentialRule | null {
  const target = `${sourceUrl}/`;
  let best: CredentialRule | null = null;
  for (const rule of rules) {
    if (
      target.startsWith(rule.urlPrefix) &&
      (best === null || rule.urlPrefix.length > best.urlPrefix.length)
    ) {
      best = rule;
    }
  }
  return best;
}

const GENERIC_SUFFIXES = ["/-/issues", "/issues"];

export function cleanPath(pathname: string): string[] | null {
  let path = pathname.replace(/\/+$/, "");
  for (const suffix of GENERIC_SUFFIXES) {
    if (path.endsWith(suffix)) {
      path = path.slice(0, -suffix.length);
      break;
    }
  }
  if (path.endsWith(".git")) path = path.slice(0, -".git".length);
  const segments = path.split("/").slice(1);
  if (segments.length === 0 || segments.some((s) => s === "" || s === "-")) return null;
  return segments;
}

interface SourceShape {
  path: string;
  label: string;
}

function shapeOf(service: Service, segments: string[]): SourceShape | null {
  const path = `/${segments.join("/")}`;
  switch (service) {
    case "backlog":
      return segments.length === 2 && segments[0] === "projects" && segments[1] !== undefined
        ? { path, label: segments[1] }
        : null;
    case "github": {
      const [first, owner, third, number] = segments;
      if (
        segments.length === 4 &&
        (first === "orgs" || first === "users") &&
        third === "projects"
      ) {
        return number !== undefined && /^\d+$/.test(number) && owner !== undefined
          ? { path, label: `${owner} の Projects #${number}` }
          : null;
      }
      return segments.length === 2 ? { path, label: `${first ?? ""}/${owner ?? ""}` } : null;
    }
    case "gitlab":
      return segments.length >= 2 ? { path, label: segments.join("/") } : null;
  }
}

/** csv の場所を絶対パスにする。使えない形なら null(FR-013)。値は通知に入れない */
function resolveCsvPath(csv: string, location: CsvLocation): string | null {
  if (!csv.toLowerCase().endsWith(".csv")) return null;
  if (csv.startsWith("~/")) return path.join(location.home, csv.slice(2));
  if (path.isAbsolute(csv)) return path.resolve(csv);
  if (location.origin !== "workspace" || location.workspaceFolder === undefined) return null;
  const resolved = path.resolve(location.workspaceFolder, csv);
  const relative = path.relative(location.workspaceFolder, resolved);
  if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    return null;
  }
  return resolved;
}

/** 設定の画面からも使う。csv のない取得元では location を使わない */
export function parseSource(
  raw: unknown,
  rules: readonly CredentialRule[],
  location: CsvLocation = { origin: "user", home: os.homedir() },
): ResolvedSource | null {
  const object = isRecord(raw) ? raw : null;
  const urlText = typeof raw === "string" ? raw : object?.["url"];
  if (typeof urlText !== "string") return null;
  const startField = object?.["startField"];
  const dueField = object?.["dueField"];
  if (startField !== undefined && typeof startField !== "string") return null;
  if (dueField !== undefined && typeof dueField !== "string") return null;
  const csv = object?.["csv"];
  if (csv !== undefined && (typeof csv !== "string" || csv === "")) return null;
  const csvPath = csv === undefined ? undefined : resolveCsvPath(csv, location);
  if (csvPath === null) return null;

  const url = parseAllowedUrl(urlText);
  if (url === null) return null;
  const segments = cleanPath(url.pathname);
  if (segments === null) return null;
  const cleanUrl = `${url.protocol}//${url.host}/${segments.join("/")}`;

  // csv を書いた取得元は、Backlog の URL の形だけで Backlog と決める(FR-015)
  const service: Service | null =
    csv === undefined
      ? (findCredentialRule(cleanUrl, rules)?.service ?? defaultServiceForHostname(url.hostname))
      : "backlog";
  if (service === null) return null;
  const shape = shapeOf(service, segments);
  if (shape === null) return null;

  const sourceId = `${service}:${url.host}${shape.path}`;
  const isDefaultHost = defaultServiceForHostname(url.hostname) !== null;
  const source: ResolvedSource = {
    sourceId,
    key: sourceId,
    service,
    host: url.host,
    url: cleanUrl,
    label: isDefaultHost ? shape.label : `${shape.label}(${url.host})`,
  };
  if (startField !== undefined) source.startField = startField;
  if (dueField !== undefined) source.dueField = dueField;
  if (csvPath !== undefined) source.csv = csvPath;
  return source;
}

/** 設定の値を検査する。形の違う案件は外し、通知の文を返す */
export function parseSettings(
  rawProjects: unknown,
  rawCredentials: unknown,
  location: CsvLocation = { origin: "user", home: os.homedir() },
): Pick<LoadedSettings, "projects" | "credentials" | "issues"> {
  return parseWith(rawProjects, parseCredentials(rawCredentials), location);
}

function parseWith(
  rawProjects: unknown,
  credentials: CredentialsResult,
  location: CsvLocation,
): Pick<LoadedSettings, "projects" | "credentials" | "issues"> {
  const issues = [...credentials.issues];
  const projects: Project[] = [];

  if (rawProjects === undefined) {
    return { projects, credentials: usableRules(credentials), issues };
  }
  if (!Array.isArray(rawProjects)) {
    issues.push("projects の形が違います");
    return { projects, credentials: usableRules(credentials), issues };
  }

  const names = new Set<string>();
  const keys = new Set<string>();
  rawProjects.forEach((rawProject: unknown, index) => {
    const where = `projects[${String(index)}]`;
    if (!isRecord(rawProject)) {
      issues.push(`${where} の形が違います`);
      return;
    }
    const name = rawProject["name"];
    if (typeof name !== "string" || name.length < 1 || name.length > 100) {
      issues.push(`${where} の name の形が違います`);
      return;
    }
    if (names.has(name)) {
      issues.push(`案件「${name}」の name が重なっています`);
      return;
    }
    names.add(name);

    const key = rawProject["key"];
    if (key !== undefined) {
      if (typeof key !== "string" || !PROJECT_KEY.test(key)) {
        issues.push(`案件「${name}」の ${where}.key の形が違います`);
        return;
      }
      if (keys.has(key)) {
        issues.push(`案件「${name}」の ${where}.key が重なっています`);
        return;
      }
      keys.add(key);
    }

    const parsed = parseProjectSources(name, rawProject["sources"], credentials, location, issues);
    if (parsed === null) return;
    if (key === undefined) {
      projects.push({ name, sources: parsed });
      return;
    }
    projects.push({
      name,
      key,
      sources: parsed.map((source) => ({ ...source, key: `${key}@${source.sourceId}` })),
    });
  });

  return { projects, credentials: usableRules(credentials), issues };
}

function usableRules(credentials: CredentialsResult): CredentialRule[] {
  return credentials.rules.filter((rule) => !credentials.duplicates.has(rule.urlPrefix));
}

function parseProjectSources(
  name: string,
  raw: unknown,
  credentials: CredentialsResult,
  location: CsvLocation,
  issues: string[],
): ResolvedSource[] | null {
  if (raw !== undefined && !Array.isArray(raw)) {
    issues.push(`案件「${name}」の sources の形が違います`);
    return null;
  }
  const list: unknown[] = raw ?? [];
  if (list.length === 0) {
    issues.push(`案件「${name}」に取得元(sources)がありません`);
    return null;
  }

  const sources = new Map<string, ResolvedSource>();
  let valid = true;
  for (const [index, item] of list.entries()) {
    const source = parseSource(item, credentials.rules, location);
    if (source === null) {
      issues.push(`案件「${name}」の sources[${String(index)}] の形が違います`);
      valid = false;
      continue;
    }
    const rule = findCredentialRule(source.url, credentials.rules);
    if (rule !== null && credentials.duplicates.has(rule.urlPrefix)) {
      issues.push(
        `案件「${name}」の sources[${String(index)}] は、credentials の重なりのため使えません`,
      );
      valid = false;
      continue;
    }
    if (!sources.has(source.sourceId)) sources.set(source.sourceId, source);
  }
  return valid ? [...sources.values()] : null;
}
