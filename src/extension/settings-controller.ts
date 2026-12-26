// 設定の画面の動き。`vscode` を import せず、ports を通して設定、環境変数、通知とやり取りする(plan Summary)。
// 外部へは通信しない(FR-018)。
import * as os from "node:os";
import { tokenEnvNames } from "../core/token-names";
import { draftFromSettings, draftToSettings, validateDraft } from "../config/settings-draft";
import { parseCredentialRule } from "../config/settings";
import type { CredentialRule, CsvLocation } from "../config/settings";
import type {
  ExtensionToSettings,
  SettingsDraft,
  SettingsMessage,
  SettingsName,
  SettingsTarget,
  SettingsToExtension,
  TargetUnavailable,
} from "../core/settings-messages";

export interface FolderState {
  hasFolder: boolean;
  trusted: boolean;
  /** 開いたフォルダーの場所。CSV の相対パスを解決するためだけに使う */
  path?: string | undefined;
}

export interface SettingsPorts {
  /** 保存先の設定の値を、読んだまま返す。信頼していない `workspace` は呼ばない */
  read(target: SettingsTarget): Record<SettingsName, unknown>;
  /** 保存先に1つの設定を書く。`undefined` はその保存先から消す */
  write: (
    target: SettingsTarget,
    name: SettingsName,
    value: unknown[] | undefined,
  ) => Promise<void>;
  /** 環境変数に値があるか。値は返さない */
  hasValue(name: string): boolean;
  folder(): FolderState;
  notify: (message: string) => void;
  /** 通知を出し、操作が選ばれたら true */
  offer: (message: string, action: string) => Promise<boolean>;
  /** 保存したので案件の一覧を作り直す。通信はしない */
  saved: () => void;
  /** 下書きで画面を開き直す */
  reopen?(target: SettingsTarget, draft: SettingsDraft): void;
  post(message: ExtensionToSettings): void;
}

/** 一度に調べる名前の上限(research R-08) */
const MAX_PRESENCE = 200;

const NAMES: readonly SettingsName[] = ["projects", "credentials", "members"];

export class SettingsController {
  /** 最後に送った保存先の中身(JSON)。外での変更との比べに使う */
  private lastSent = new Map<SettingsTarget, string>();

  /** 画面に出している保存先。外での変更の比べに使う */
  private shown: SettingsTarget | undefined;

  /** 自分の保存の最中か。この間の変更の通知は無視する(research R-04) */
  private saving = false;

  /** 初めての保存を知らせた保存先。パネルを閉じると忘れる(FR-021) */
  private notified = new Set<SettingsTarget>();

  /** 直近の下書き。メモリだけに置き、保存の成功で消す(research R-05) */
  private latest: { target: SettingsTarget; draft: SettingsDraft } | undefined;

  constructor(
    private readonly ports: SettingsPorts,
    private readonly restore?: { target: SettingsTarget; draft: SettingsDraft },
  ) {}

  /** パネルが閉じられたあと。下書きが保存済みと違えば知らせる(FR-019) */
  async closed(): Promise<void> {
    const pending = this.latest;
    this.latest = undefined;
    this.notified.clear();
    if (pending === undefined) return;
    const saved = draftFromSettings(
      this.ports.read(pending.target),
      this.csvLocation(pending.target),
    ).draft;
    if (JSON.stringify(saved) === JSON.stringify(pending.draft)) return;
    const yes = await this.ports.offer("保存していない設定の変更がありました", "開き直す");
    if (yes) this.ports.reopen?.(pending.target, pending.draft);
  }

  /** 設定の変更の通知。最後に送った中身と違うときだけ `settings` を送る(FR-020、research R-04) */
  configChanged(): void {
    const target = this.shown;
    if (this.saving || target === undefined || this.unavailable(target) !== null) return;
    if (this.snapshot(target) === this.lastSent.get(target)) return;
    this.send(target);
  }

  /** CSV の場所の検査の前提。相対パスは、フォルダーの設定のときだけ、そのフォルダーから解決する */
  private csvLocation(target: SettingsTarget): CsvLocation {
    const folder = target === "workspace" ? this.ports.folder().path : undefined;
    return {
      origin: target === "workspace" ? "workspace" : "user",
      home: os.homedir(),
      ...(folder === undefined ? {} : { workspaceFolder: folder }),
    };
  }

  private snapshot(target: SettingsTarget): string {
    const raw = this.ports.read(target);
    return JSON.stringify(NAMES.map((name) => raw[name]));
  }

  private async save(target: SettingsTarget, draft: SettingsDraft): Promise<void> {
    // フォルダーの割り当ては、読むときにユーザーの設定と足し合わせる。検査も同じにする
    const userRules =
      target === "workspace" ? credentialRulesOf(this.ports.read("global").credentials) : [];
    const issues = validateDraft(draft, userRules, this.csvLocation(target));
    if (issues.length > 0) {
      this.ports.post({ type: "saveResult", ok: false, issues, written: [], failed: false });
      return;
    }
    if (this.unavailable(target) !== null) {
      this.ports.post({ type: "saveResult", ok: false, issues: [], written: [], failed: true });
      return;
    }
    const values = draftToSettings(draft);
    const written: SettingsName[] = [];
    if (!this.notified.has(target)) {
      this.notified.add(target);
      this.ports.notify(
        "初めての保存です。設定のファイルのコメントと書いてあった順番は、保存で失われることがあります",
      );
    }
    this.saving = true;
    try {
      for (const name of NAMES) {
        await this.ports.write(target, name, values[name]);
        written.push(name);
      }
    } catch {
      // 例外の文は画面に出さない(FR-022)。書けたものは戻さない
      this.saving = false;
      this.lastSent.set(target, this.snapshot(target));
      if (written.length > 0) this.ports.saved();
      this.ports.post({ type: "saveResult", ok: false, issues: [], written, failed: true });
      return;
    }
    this.saving = false;
    this.lastSent.set(target, this.snapshot(target));
    this.latest = undefined;
    this.ports.saved();
    this.ports.post({ type: "saveResult", ok: true, issues: [], written, failed: false });
  }

  handle(message: SettingsToExtension): Promise<void> {
    switch (message.type) {
      case "ready":
        this.send(this.restore?.target ?? this.initialTarget(), this.restore?.draft);
        break;
      case "draft":
        this.latest = { target: message.target, draft: message.draft };
        break;
      case "save":
        return this.save(message.target, message.draft);
      case "load":
        if (this.unavailable(message.target) === null) this.send(message.target);
        break;
      default:
        break;
    }
    return Promise.resolve();
  }

  /** 選べない理由。選べるときは null */
  private unavailable(target: SettingsTarget): TargetUnavailable | null {
    if (target === "global") return null;
    const { hasFolder, trusted } = this.ports.folder();
    if (!hasFolder) return "no-folder";
    return trusted ? null : "untrusted";
  }

  /** フォルダーの設定に案件があれば `workspace`、なければ `global`(FR-007) */
  private initialTarget(): SettingsTarget {
    if (this.unavailable("workspace") !== null) return "global";
    const projects = this.ports.read("workspace").projects;
    return Array.isArray(projects) && projects.length > 0 ? "workspace" : "global";
  }

  /** もう一方の保存先に値があるか。選べない `workspace` は読まない(FR-024、FR-026) */
  private otherOf(target: SettingsTarget): SettingsMessage["other"] {
    const other: SettingsTarget = target === "global" ? "workspace" : "global";
    if (this.unavailable(other) !== null) {
      return { projects: false, members: false, credentials: false };
    }
    const raw = this.ports.read(other);
    const has = (name: SettingsName) => Array.isArray(raw[name]) && raw[name].length > 0;
    return { projects: has("projects"), members: has("members"), credentials: has("credentials") };
  }

  private send(target: SettingsTarget, draft?: SettingsDraft): void {
    const raw = this.ports.read(target);
    const loaded = draftFromSettings(raw, this.csvLocation(target));
    const workspace = this.unavailable("workspace");
    const names = tokenEnvNames(loaded.draft.credentials, loaded.draft.projects);
    const presenceSkipped = names.length > MAX_PRESENCE;
    const presence: Record<string, boolean> = {};
    if (!presenceSkipped) for (const name of names) presence[name] = this.ports.hasValue(name);
    const message: SettingsMessage = {
      type: "settings",
      target,
      targets: { global: true, workspace: workspace ?? true },
      draft: draft ?? loaded.draft,
      loadIssues: loaded.loadIssues,
      shapeNotice: loaded.shapeNotice,
      presence,
      presenceSkipped,
      other: this.otherOf(target),
      oversize: loaded.oversize,
    };
    this.shown = target;
    this.lastSent.set(target, JSON.stringify(NAMES.map((name) => raw[name])));
    this.ports.post(message);
  }
}

/** 設定の credentials から、形の正しい行だけを割り当てにする */
function credentialRulesOf(raw: unknown): CredentialRule[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((row: unknown) => {
    const rule = parseCredentialRule(row);
    return rule === null ? [] : [rule];
  });
}
