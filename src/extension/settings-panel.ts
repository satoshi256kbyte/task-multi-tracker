// 設定の画面の WebviewPanel。1つだけ開き、すでに開いていれば前に出す(FR-001)。
// 届いたメッセージは `parseSettingsMessage` に通し、`SettingsController` へ渡す(FR-016)。
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import * as vscode from "vscode";
import { hasValue } from "../config/env";
import { parseSettingsMessage } from "../core/settings-messages";
import type { SettingsDraft, SettingsName, SettingsTarget } from "../core/settings-messages";
import { contentSecurityPolicy } from "./panel";
import { SettingsController } from "./settings-controller";

export const OPEN_SETTINGS_COMMAND = "taskMultiTracker.openSettings";

const NAMES: readonly SettingsName[] = ["projects", "credentials", "members"];

function configuration(): vscode.WorkspaceConfiguration {
  return vscode.workspace.getConfiguration("taskMultiTracker");
}

export class SettingsPanel {
  private panel: vscode.WebviewPanel | undefined;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly onSaved: () => void,
  ) {}

  async open(restore?: { target: SettingsTarget; draft: SettingsDraft }): Promise<void> {
    if (this.panel !== undefined) {
      this.panel.reveal();
      return;
    }
    const { extensionUri } = this;
    const panel = vscode.window.createWebviewPanel(
      "taskMultiTracker.settings",
      "Task Multi Tracker: 設定",
      vscode.ViewColumn.Active,
      {
        enableScripts: true,
        localResourceRoots: [vscode.Uri.joinPath(extensionUri, "dist")],
      },
    );
    this.panel = panel;
    const controller = new SettingsController(
      {
        read(target: SettingsTarget) {
          const config = configuration();
          const values = {} as Record<SettingsName, unknown>;
          for (const name of NAMES) {
            const inspected = config.inspect(name);
            values[name] = target === "global" ? inspected?.globalValue : inspected?.workspaceValue;
          }
          return values;
        },
        write(target, name, value) {
          const where =
            target === "global"
              ? vscode.ConfigurationTarget.Global
              : vscode.ConfigurationTarget.Workspace;
          return Promise.resolve(configuration().update(name, value, where));
        },
        hasValue: (name) => hasValue(name),
        folder: () => ({
          hasFolder: (vscode.workspace.workspaceFolders?.length ?? 0) > 0,
          trusted: vscode.workspace.isTrusted,
          // 設定を読むとき(activate)と同じく、最初のフォルダーから解決する
          path: vscode.workspace.workspaceFolders?.[0]?.uri.fsPath,
        }),
        notify: (message) => {
          void vscode.window.showInformationMessage(message);
        },
        offer: async (message, action) =>
          (await vscode.window.showInformationMessage(message, action)) === action,
        saved: () => {
          this.onSaved();
        },
        reopen: (target, draft) => {
          void this.open({ target, draft });
        },
        post: (message) => {
          void panel.webview.postMessage(message);
        },
      },
      restore,
    );
    const watch = vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration("taskMultiTracker")) controller.configChanged();
    });
    panel.onDidDispose(() => {
      watch.dispose();
      this.panel = undefined;
      void controller.closed();
    });
    panel.webview.onDidReceiveMessage((raw: unknown) => {
      // 知らない種類と形の違うメッセージは捨てる
      const message = parseSettingsMessage(raw);
      if (message !== null) void controller.handle(message);
    });
    panel.webview.html = await this.html(panel.webview);
  }

  private async html(webview: vscode.Webview): Promise<string> {
    const nonce = randomBytes(16).toString("base64");
    const script = webview
      .asWebviewUri(vscode.Uri.joinPath(this.extensionUri, "dist", "settings.js"))
      .toString();
    const template = await readFile(
      vscode.Uri.joinPath(this.extensionUri, "webview", "settings.html").fsPath,
      "utf8",
    );
    return template
      .replaceAll("{{csp}}", contentSecurityPolicy(nonce, webview.cspSource))
      .replaceAll("{{nonce}}", nonce)
      .replaceAll("{{script}}", script);
  }
}
