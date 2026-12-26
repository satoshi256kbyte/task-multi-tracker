// 起動の処理。設定と控えを読んで、案件の TreeView を出す(contracts/commands.md)。通信はしない。
import os from "node:os";
import path from "node:path";
import * as vscode from "vscode";
import { readMembers, readSettings } from "../config/settings";
import type { LoadedSettings } from "../config/settings";
import type { Member } from "../core/assignee";
import type { CommentStatus, ViewScope } from "../core/messages";
import { buildState } from "../core/view-state";
import { emptyCache, loadCacheWithNotice } from "../storage/cache";
import type { CacheFile } from "../core/types";
import { REFRESH_COMMAND, registerRefetchAllCommand, registerRefreshCommand } from "./commands";
import type { RefreshContext, SourceErrorEntry } from "./commands";
import { registerShowAssigneesCommand } from "./assignees-command";
import { openTask } from "./open-task";
import { BoardPanels } from "./panel";
import { OPEN_SETTINGS_COMMAND, SettingsPanel } from "./settings-panel";
import { RunLock } from "./refresh";
import { RefreshStatus } from "./status-bar";
import { OPEN_COMMAND, ProjectTree } from "./tree";

function isScope(value: unknown): value is ViewScope {
  if (typeof value !== "object" || value === null) return false;
  const scope = value as Record<string, unknown>;
  switch (scope["kind"]) {
    case "project":
      return true;
    case "service":
      return (
        scope["service"] === "backlog" ||
        scope["service"] === "github" ||
        scope["service"] === "gitlab"
      );
    case "source":
      return typeof scope["sourceKey"] === "string";
    default:
      return false;
  }
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const cacheFile = path.join(context.globalStorageUri.fsPath, "cache.json");
  let cache: CacheFile = emptyCache();
  let settings: LoadedSettings = {
    projects: [],
    credentials: [],
    userCredentials: [],
    userHosts: new Set(),
    issues: [],
  };
  let members: Member[] = [];

  const lock = new RunLock();
  const errors = new Map<string, SourceErrorEntry>();
  const comments = new Map<string, CommentStatus>();
  const reviewFailed = new Set<string>();
  const incompleteWaits = new Map<string, number>();
  const status = new RefreshStatus();
  const log = vscode.window.createOutputChannel("Task Multi Tracker");
  const tree = new ProjectTree();
  const settingsPanel = new SettingsPanel(context.extensionUri, () => {
    loadSettings();
  });
  const panels = new BoardPanels({
    extensionUri: context.extensionUri,
    buildState(projectName, scope) {
      const project = settings.projects.find((p) => p.name === projectName);
      return project === undefined
        ? null
        : buildState(
            projectName,
            scope,
            project.sources,
            cache,
            lock.running,
            errors,
            members,
            comments,
            reviewFailed,
            incompleteWaits,
          );
    },
    onRefresh(projectName, scope) {
      void vscode.commands.executeCommand(REFRESH_COMMAND, projectName, scope);
    },
    onOpenTask(projectName, id) {
      const project = settings.projects.find((p) => p.name === projectName);
      if (project === undefined) return;
      void openTask(id, project.sources, cache, (url) =>
        vscode.env.openExternal(vscode.Uri.parse(url, true)),
      );
    },
  });

  function loadSettings(): void {
    const config = vscode.workspace.getConfiguration("taskMultiTracker");
    // inspect() の workspaceValue だけを使う。マルチルートでは .code-workspace の値で、
    // 各フォルダーの設定(workspaceFolderValue)は読まない(FR-009)。制限モードではワークスペースの値を使わない(FR-010)
    const trusted = vscode.workspace.isTrusted;
    const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    settings = readSettings(config, trusted, {
      home: os.homedir(),
      ...(folder === undefined ? {} : { workspaceFolder: folder }),
    });
    const loadedMembers = readMembers(config, trusted);
    members = loadedMembers.members;
    tree.setProjects(settings.projects);
    panels.closeMissing((name) => settings.projects.some((p) => p.name === name));
    panels.refreshAll();
    // 案件名とキーの名前だけで作った文。設定の値は入っていない(FR-014)
    for (const issue of settings.issues) void vscode.window.showWarningMessage(issue);
    // 対応表の通知は場所だけ(FR-010)
    for (const issue of loadedMembers.issues) {
      void vscode.window.showWarningMessage(`members の ${issue} が使えません`);
    }
  }

  const loaded = await loadCacheWithNotice(cacheFile);
  cache = loaded.cache;
  if (loaded.notice !== null) void vscode.window.showWarningMessage(loaded.notice);
  loadSettings();

  const refreshContext: RefreshContext = {
    cacheFile,
    getSettings: () => settings,
    getCache: () => cache,
    setCache(next) {
      cache = next;
    },
    errors,
    comments,
    reviewFailed,
    incompleteWaits,
    state: context.workspaceState,
    lock,
    status,
    log,
    onChanged: () => {
      panels.refreshAll();
    },
  };

  context.subscriptions.push(
    status,
    log,
    registerRefreshCommand(refreshContext),
    registerRefetchAllCommand(refreshContext),
    registerShowAssigneesCommand(() => ({ cache, members })),
    vscode.commands.registerCommand(OPEN_SETTINGS_COMMAND, async () => {
      await settingsPanel.open();
    }),
    vscode.window.registerTreeDataProvider("taskMultiTracker.projects", tree),
    vscode.commands.registerCommand(OPEN_COMMAND, async (projectName: unknown, scope: unknown) => {
      // 一覧にない案件と形の違う範囲は無視する
      if (typeof projectName !== "string" || !isScope(scope)) return;
      if (!settings.projects.some((p) => p.name === projectName)) return;
      await panels.open(projectName, scope);
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration("taskMultiTracker")) loadSettings();
    }),
    // 信頼したら、ワークスペースの設定で案件の一覧を作り直す。通信はしない(FR-011)
    vscode.workspace.onDidGrantWorkspaceTrust(() => {
      loadSettings();
    }),
  );
}

export function deactivate(): void {
  // 後始末はない
}
