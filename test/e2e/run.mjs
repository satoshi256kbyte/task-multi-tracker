// ExTester で、本物の VS Code に .vsix を入れて E2E を動かす。
// 先に `pnpm run package` で .vsix を作っておく。Linux では xvfb-run の中で動かす。
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { ExTester, ReleaseQuality } from "vscode-extension-tester";

const VSCODE_VERSION = "1.100.0";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const storage = path.join(root, "test-resources");

// 偽の API に送る、テスト用の値。本物のトークンではない
process.env["TMT_BACKLOG_TOKEN"] = "e2e-backlog-token";
process.env["TMT_GITHUB_TOKEN"] = "e2e-github-token";
process.env["TMT_GITLAB_TOKEN"] = "e2e-gitlab-token";

const tester = new ExTester(storage, ReleaseQuality.Stable, path.join(storage, "extensions"));
await tester.downloadCode(VSCODE_VERSION);
await tester.downloadChromeDriver(VSCODE_VERSION);
await tester.installVsix({ vsixFile: path.join(root, "task-multi-tracker.vsix") });

const code = await tester.runTests("out/e2e/**/*.test.js", {
  vscodeVersion: VSCODE_VERSION,
  settings: path.join(root, "test/e2e/settings.json"),
  config: path.join(root, "test/e2e/.mocharc.json"),
  cleanup: true,
  resources: [],
});
process.exit(code);
