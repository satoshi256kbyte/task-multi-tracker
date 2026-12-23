// Webview の入口。拡張機能とは postMessage だけでやり取りする(contracts/webview-messages.md)。
import type { StateMessage, WebviewToExtension } from "../core/messages";
import { isTrustedOrigin } from "./origin";
import { mountBoard } from "./render";

declare function acquireVsCodeApi(): { postMessage(message: WebviewToExtension): void };

function isState(value: unknown): value is StateMessage {
  return (
    typeof value === "object" && value !== null && (value as { type?: unknown }).type === "state"
  );
}

const root = document.getElementById("root");
if (root !== null) {
  const vscode = acquireVsCodeApi();
  const board = mountBoard(root, {
    onRefresh: () => {
      vscode.postMessage({ type: "refresh" });
    },
    onOpenTask: (id) => {
      vscode.postMessage({ type: "openTask", id });
    },
  });
  window.addEventListener("message", (event: MessageEvent) => {
    // 送り元が VS Code の Webview の外枠でないメッセージは捨てる。
    // CodeQL 向けにも、受け口で明示的な origin 比較を行う。
    const TRUSTED_ORIGIN_PREFIX = "vscode-webview://";
    if (event.origin !== TRUSTED_ORIGIN_PREFIX) return;
    // そのうえで isTrustedOrigin が、ホストの部分まで厳しく確かめる
    if (!isTrustedOrigin(event.origin)) return;
    if (isState(event.data)) board.update(event.data);
  });
  vscode.postMessage({ type: "ready" });
}
