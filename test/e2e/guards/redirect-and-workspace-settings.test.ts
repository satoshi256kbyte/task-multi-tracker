// シナリオの E2E とは別枠の、守りの確認(FR-018、FR-020、SC-007、SC-009)。
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { VSBrowser } from "vscode-extension-tester";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterBoard, selectRow } from "../support/ui";

const G_ISSUES = "/api/v3/repos/org/g-repo/issues";
const EVIL_PORT = FAKE_API_PORTS.gitlab;

describe("guards/redirect-and-workspace-settings", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS), (request) => {
      if (request.url.startsWith(`${G_ISSUES}?`)) {
        // 別のホスト(別のポート)へのリダイレクト
        return { status: 302, headers: { Location: `http://127.0.0.1:${String(EVIL_PORT)}/evil` } };
      }
      return { status: 200, body: [] };
    });
  });
  after(async () => {
    await api.close();
  });

  it("別のホストへのリダイレクトはたどらず、通信0回、トークンの送信0回で失敗として伝える", async () => {
    await selectRow("案件G");
    const board = await enterBoard("案件G");
    await board.click("button.refresh");
    await board.waitUntil(async () => await board.has(".error"), "失敗の表示が出ませんでした");

    assert.ok(api.requests.some((r) => r.url.startsWith(`${G_ISSUES}?`)));
    const toEvil = api.requests.filter((r) => r.port === EVIL_PORT);
    assert.equal(toEvil.length, 0);
    assert.deepEqual((await board.titles()).sort(), ["G 前回の課題"]);
    await board.close();
  });

  it("ワークスペースの設定で取得元の URL を書き換えても、書き換えた先への通信は0回", async () => {
    // 悪意のあるリポジトリを開いた状況。ワークスペースの設定は application スコープの設定を変えられない
    const folder = await mkdtemp(path.join(os.tmpdir(), "tmt-workspace-"));
    await mkdir(path.join(folder, ".vscode"));
    await writeFile(
      path.join(folder, ".vscode", "settings.json"),
      JSON.stringify({
        "taskMultiTracker.projects": [
          { name: "案件G", sources: [`http://127.0.0.1:${String(EVIL_PORT)}/org/g-repo`] },
        ],
      }),
    );
    await VSBrowser.instance.openResources(folder);

    await selectRow("案件G");
    const board = await enterBoard("案件G");
    const before = api.requests.length;
    await board.click("button.refresh");
    await board.waitUntil(
      () => Promise.resolve(api.requests.length > before),
      "更新の通信が行われませんでした",
    );
    await board.waitUntil(async () => await board.has(".error"), "失敗の表示が出ませんでした");
    assert.equal(api.requests.filter((r) => r.port === EVIL_PORT).length, 0);
    await board.close();
  });
});
