import { describe, expect, it } from "vitest";
import { isTrustedOrigin } from "../../src/webview/origin";

// CodeQL の指摘(js/missing-origin-check)への対応。docs/セキュリティ.md「Webview」
describe("isTrustedOrigin", () => {
  it("VS Code の Webview の外枠から来たメッセージは受ける", () => {
    expect(isTrustedOrigin("vscode-webview://0a1b2c3d-4e5f")).toBe(true);
  });

  it("ほかのオリジンから来たメッセージは受けない", () => {
    expect(isTrustedOrigin("https://example.com")).toBe(false);
    expect(isTrustedOrigin("http://127.0.0.1:18081")).toBe(false);
    expect(isTrustedOrigin("null")).toBe(false);
    expect(isTrustedOrigin("")).toBe(false);
  });

  it("名前が似ているだけのオリジンは受けない", () => {
    expect(isTrustedOrigin("https://vscode-webview://evil")).toBe(false);
    expect(isTrustedOrigin("vscode-webview.example.com")).toBe(false);
  });
});
