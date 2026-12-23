import assert from "node:assert/strict";
import { githubIssue, startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterBoard, selectRow } from "../support/ui";

describe("refresh-project-tasks/keep-tasks-when-a-service-fails", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS), (request) => {
      // Backlog はトークンの期限切れで 401。GitHub は成功する
      if (request.url.startsWith("/api/v2/projects/PROJ_E")) return { status: 401 };
      if (request.url.startsWith("/api/v3/repos/org/e-repo/issues")) {
        return { status: 200, body: [githubIssue("org/e-repo", 1, "E 新しい題名")] };
      }
      return undefined;
    });
  });
  after(async () => {
    await api.close();
  });

  it("失敗した取得元は前回のまま、他は新しくなり、期限切れが伝わる(FR-005、FR-014)", async () => {
    await selectRow("案件E");
    const board = await enterBoard("案件E");
    await board.click("button.refresh");
    await board.waitUntil(async () => await board.has(".error"), "失敗の表示が出ませんでした");

    assert.deepEqual((await board.titles()).sort(), ["E Backlog 前回の課題", "E 新しい題名"]);
    const error = await board.text(".error");
    assert.ok(error.includes("PROJ_E"));
    assert.ok(error.includes("期限切れ"));
    assert.ok(error.includes("401"));

    // トークンの値と URL は、画面のどこにも出ない。
    // ホスト名は、デフォルトでないホストの取得元の名前に付く決まりなので(docs/画面構成.md)、URL の形で見る
    const page = await board.text("body");
    assert.ok(!page.includes("e2e-backlog-token"));
    assert.ok(!page.includes("http://"));
    assert.ok(!page.includes("https://"));
    assert.ok(!page.includes("apiKey"));
    await board.close();
  });
});
