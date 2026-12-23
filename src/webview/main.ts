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
    // 先に、この場で送り元の頭を見る(CodeQL js/missing-origin-check は、受け口の中の比較を探す)。
    // 送り元は `vscode-webview://<id>` の形で、後ろに id が付く。頭だけを比べる(`!==` で全体を比べると、本物のメッセージも捨てる)。
    // そのうえで isTrustedOrigin が、ホストの部分まで厳しく確かめる
    if (!event.origin.startsWith("vscode-webview://")) return;
    if (!isTrustedOrigin(event.origin)) return;
    if (isState(event.data)) board.update(event.data);
  });
  vscode.postMessage({ type: "ready" });
}
