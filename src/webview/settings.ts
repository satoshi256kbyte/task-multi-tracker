// 設定の画面の入口。拡張機能とは postMessage だけでやり取りする(contracts/settings-ui.md)。
import type { ExtensionToSettings, SettingsToExtension } from "../core/settings-messages";
import { isTrustedOrigin } from "./origin";
import { mountSettings } from "./settings-render";

declare function acquireVsCodeApi(): { postMessage(message: SettingsToExtension): void };

function isSettings(value: unknown): value is ExtensionToSettings {
  if (typeof value !== "object" || value === null) return false;
  const type = (value as { type?: unknown }).type;
  return type === "settings" || type === "saveResult";
}

const root = document.getElementById("root");
if (root !== null) {
  const vscode = acquireVsCodeApi();
  const view = mountSettings(root, {
    post: (message) => {
      vscode.postMessage(message);
    },
  });
  window.addEventListener("message", (event: MessageEvent) => {
    // 送り元が VS Code の Webview の外枠でないメッセージは捨てる(課題の画面と同じ確認)
    if (event.origin !== window.location.origin) return;
    if (!isTrustedOrigin(event.origin)) return;
    if (isSettings(event.data)) view.update(event.data);
  });
  vscode.postMessage({ type: "ready" });
}
