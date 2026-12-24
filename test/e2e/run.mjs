// ExTester で、本物の VS Code に .vsix を入れて E2E を動かす。
// 先に `pnpm run package` で .vsix を作っておく。Linux では xvfb-run の中で動かす。画面は 1280x1024 以上にする(小さいと、サイドバーの案件が画面の外に出て選べない)。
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

// 守りの E2E(guards)は、途中で VS Code を別のフォルダで開き直す。
// 同じ VS Code で動かすと、後に続くシナリオの E2E が画面を見失うため、別の回に分けて最後に動かす。
// 使い方: node test/e2e/run.mjs scenarios | legacy | guards
const SUITES = {
  scenarios: [
    "view-project-tasks",
    "match-assignees",
    "refresh-project-tasks",
    "refetch-all-tasks",
    "switch-task-view",
    "open-original-task",
  ].map((dir) => `out/e2e/test/e2e/${dir}/*.test.js`),
  // 版 1 の控えで起動する回。控えの置き方を変えるので、別の回にする
  legacy: ["out/e2e/test/e2e/view-project-tasks/view-a-project-never-refreshed.test.js"],
  guards: ["out/e2e/test/e2e/guards/*.test.js"],
};
const suite = process.argv[2] ?? "scenarios";
const files = SUITES[suite];
if (suite === "legacy") process.env["TMT_E2E_LEGACY_CACHE"] = "1";
if (files === undefined) {
  process.stderr.write(`知らない回です: ${suite}\n`);
  process.exit(2);
}

const code = await tester.runTests(files, {
  vscodeVersion: VSCODE_VERSION,
  settings: path.join(root, "test/e2e/settings.json"),
  config: path.join(root, "test/e2e/.mocharc.json"),
  cleanup: true,
  resources: [],
});
process.exit(code);
