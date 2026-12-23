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
    // 外枠とこの画面は同じオリジン(`vscode-webview://<id>`)なので、自分のオリジンと完全に一致するかを見る。
    // CodeQL js/missing-origin-check は、event.origin の一致の比較(===、!==)を、送り元の確認として数える。
    // 頭だけの比較(event.origin.startsWith)は、確認として数えない
    if (event.origin !== window.location.origin) return;
    if (!isTrustedOrigin(event.origin)) return;
    if (isState(event.data)) board.update(event.data);
  });
  vscode.postMessage({ type: "ready" });
}
