import assert from "node:assert/strict";
import { githubIssue, startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterBoard, runRefetchAll, selectRow } from "../support/ui";

const H_ISSUES = "/api/v3/repos/org/h-repo/issues";

describe("refetch-all-tasks/refetch-every-task", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS), (request) => {
      if (request.url.startsWith(H_ISSUES)) {
        // 元のサービスでは、3つ目の課題が消えている
        return {
          status: 200,
          body: [
            githubIssue("org/h-repo", 1, "H 新しい題名 1"),
            githubIssue("org/h-repo", 2, "H 新しい題名 2"),
          ],
        };
      }
      return undefined;
    });
  });
  after(async () => {
    await api.close();
  });

  it("全部取り直すと、元で消えた課題が画面から消える(FR-006)", async () => {
    await selectRow("案件H");
    const before = await enterBoard("案件H");
    assert.equal((await before.titles()).length, 3);
    await before.close();

    await runRefetchAll();
    const board = await enterBoard("案件H");
    await board.waitUntil(
      async () => (await board.titles()).includes("H 新しい題名 1"),
      "全部取り直しの結果が画面に出ませんでした",
    );
    assert.deepEqual((await board.titles()).sort(), ["H 新しい題名 1", "H 新しい題名 2"]);

    // 前回の時刻は使わず、作った順の古い順に頼み、確認は出さずに始まる
    const calls = api.requests.filter((r) => r.url.startsWith(H_ISSUES));
    assert.equal(calls.length, 1);
    const query = new URL(`http://x${calls[0]?.url ?? ""}`).searchParams;
    assert.equal(query.get("sort"), "created");
    assert.equal(query.get("direction"), "asc");
    assert.equal(query.has("since"), false);
    assert.ok(api.requests.every((r) => r.method === "GET"));
    await board.close();
  });
});
