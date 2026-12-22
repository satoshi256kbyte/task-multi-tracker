import assert from "node:assert/strict";
import { githubIssue, startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterBoard, runRefetchAll, selectRow, waitForNotification } from "../support/ui";

const I_OK = "/api/v3/repos/org/i-ok/issues";
const I_FAIL = "/api/v4/projects/group%2Fi-fail/issues";

describe("refetch-all-tasks/keep-tasks-when-a-refetch-fails", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS), (request) => {
      if (request.url.startsWith(I_OK)) {
        return { status: 200, body: [githubIssue("org/i-ok", 1, "I 新しい題名")] };
      }
      // GitLab は認証に失敗する
      if (request.url.startsWith(I_FAIL)) return { status: 401 };
      return undefined;
    });
  });
  after(async () => {
    await api.close();
  });

  it("失敗した取得元の課題は消えず、失敗した取得元と理由、もう一度選ぶことを伝える(FR-017)", async () => {
    await selectRow("案件I");
    const before = await enterBoard("案件I");
    assert.equal((await before.titles()).length, 3);
    await before.close();

    await runRefetchAll();
    const note = await waitForNotification("i-fail", "失敗の通知が出ませんでした");
    assert.ok(note.includes("案件I"));
    assert.ok(note.includes("HTTP 401"));
    assert.ok(note.includes("もう一度、全部取り直すを押してください"));
    assert.ok(!note.includes("http://"));
    assert.ok(!note.includes("e2e-gitlab-token"));

    const board = await enterBoard("案件I");
    await board.waitUntil(
      async () => !(await board.titles()).includes("I 元で消えた課題"),
      "取れた取得元の結果が画面に出ませんでした",
    );
    // 取れた取得元は取り直され、失敗した取得元の課題は残る
    assert.deepEqual(
      (await board.titles()).sort(),
      ["I 失敗した取得元の課題", "I 新しい題名"].sort(),
    );
    await board.close();
  });
});
