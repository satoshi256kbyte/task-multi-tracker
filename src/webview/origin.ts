// Webview が受けるメッセージの送り元の確認(docs/セキュリティ.md「Webview」)。
// VS Code の Webview では、拡張機能からのメッセージは `vscode-webview://<id>` のオリジンの外枠から届く。
// ほかのオリジンから届いたメッセージは、状態として受けない。
const WEBVIEW_ORIGIN = /^vscode-webview:\/\/[^/\s]+$/;

export function isTrustedOrigin(origin: string): boolean {
  return WEBVIEW_ORIGIN.test(origin);
}
