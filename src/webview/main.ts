// Webview の入口。拡張機能とは postMessage だけでやり取りする(contracts/webview-messages.md)。
import type { StateMessage, WebviewToExtension } from "../core/messages";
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
    if (isState(event.data)) board.update(event.data);
  });
  vscode.postMessage({ type: "ready" });
}
