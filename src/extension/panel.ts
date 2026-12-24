// 課題の画面の WebviewPanel。案件ごとに1つで、どの行から開いても同じパネルを使う(docs/画面構成.md)。
// 控えを読んで見せるだけで、通信しない(FR-003)。
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import * as vscode from "vscode";
import { parseWebviewMessage } from "../core/messages";
import type { StateMessage, ViewScope } from "../core/messages";

export interface PanelDeps {
  extensionUri: vscode.Uri;
  /** 案件の名前から、そのときの状態を作る。案件が設定になければ null */
  buildState(projectName: string, scope: ViewScope): StateMessage | null;
  /** Webview の更新ボタン。見せている範囲の取得元だけを更新する(FR-004)。実行中なら無視される */
  onRefresh(projectName: string, scope: ViewScope): void;
  /** 題名が押された。id が控えにあり、URL が条件を満たすときだけブラウザで開く(FR-009) */
  onOpenTask(projectName: string, id: string): void;
}

interface Entry {
  panel: vscode.WebviewPanel;
  scope: ViewScope;
  /** 案件の一覧から開いた回数。画面が見せ方を作り直す合図 */
  openSeq: number;
}

/** docs/セキュリティ.md の CSP。外部の読み込みをせず、nonce 付きのスクリプトとスタイルだけ */
export function contentSecurityPolicy(nonce: string, cspSource: string): string {
  return `default-src 'none'; img-src ${cspSource}; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';`;
}

export class BoardPanels {
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly deps: PanelDeps) {}

  async open(projectName: string, scope: ViewScope): Promise<void> {
    const existing = this.entries.get(projectName);
    if (existing !== undefined) {
      existing.scope = scope;
      existing.openSeq += 1;
      existing.panel.reveal();
      this.post(projectName);
      return;
    }
    const { extensionUri } = this.deps;
    const panel = vscode.window.createWebviewPanel(
      "taskMultiTracker.board",
      projectName,
      vscode.ViewColumn.Active,
      {
        enableScripts: true,
        localResourceRoots: [
          vscode.Uri.joinPath(extensionUri, "dist"),
          vscode.Uri.joinPath(extensionUri, "media"),
        ],
      },
    );
    this.entries.set(projectName, { panel, scope, openSeq: 1 });
    panel.onDidDispose(() => this.entries.delete(projectName));
    panel.webview.onDidReceiveMessage((raw: unknown) => {
      // 知らない種類と形の違うメッセージは捨てる
      const message = parseWebviewMessage(raw);
      if (message?.type === "ready") this.post(projectName);
      if (message?.type === "refresh") {
        const current = this.entries.get(projectName);
        if (current !== undefined) this.deps.onRefresh(projectName, current.scope);
      }
      if (message?.type === "openTask") this.deps.onOpenTask(projectName, message.id);
    });
    panel.webview.html = await this.html(panel.webview);
  }

  /** 設定か控えが変わったときに、開いているパネルへ状態を送り直す */
  refreshAll(): void {
    for (const name of this.entries.keys()) this.post(name);
  }

  /** 設定から消えた案件のパネルを閉じる */
  closeMissing(isKnown: (projectName: string) => boolean): void {
    for (const [name, entry] of this.entries) {
      if (!isKnown(name)) entry.panel.dispose();
    }
  }

  private post(projectName: string): void {
    const entry = this.entries.get(projectName);
    if (entry === undefined) return;
    const state = this.deps.buildState(projectName, entry.scope);
    if (state !== null) void entry.panel.webview.postMessage({ ...state, openSeq: entry.openSeq });
  }

  private async html(webview: vscode.Webview): Promise<string> {
    const nonce = randomBytes(16).toString("base64");
    const script = webview
      .asWebviewUri(vscode.Uri.joinPath(this.deps.extensionUri, "dist", "webview.js"))
      .toString();
    const template = await readFile(
      vscode.Uri.joinPath(this.deps.extensionUri, "webview", "index.html").fsPath,
      "utf8",
    );
    const media = webview
      .asWebviewUri(vscode.Uri.joinPath(this.deps.extensionUri, "media"))
      .toString();
    return template
      .replaceAll("{{csp}}", contentSecurityPolicy(nonce, webview.cspSource))
      .replaceAll("{{media}}", media)
      .replaceAll("{{nonce}}", nonce)
      .replaceAll("{{script}}", script);
  }
}
