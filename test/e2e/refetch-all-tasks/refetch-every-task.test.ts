import assert from "node:assert/strict";
import { githubIssue, gitlabIssue, gitlabMergeRequest, startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterBoard, runRefetchAll, selectRow } from "../support/ui";

const H_ISSUES = "/api/v3/repos/org/h-repo/issues";
const M_ISSUES = "/api/v4/projects/group%2Fp-lab/issues";
const M_MRS = "/api/v4/projects/group%2Fp-lab/merge_requests";

describe("refetch-all-tasks/refetch-every-task", () => {
  let api: FakeApi;
  // 全部取り直しはすべての案件を取りに行く。1つ目のテストの間は 案件P に答えず(404)、控えを前回のままにする
  let serveM = false;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS), (request) => {
      if (request.url.startsWith(`${H_ISSUES}?`)) {
        // 元のサービスでは、3つ目の課題が消えている
        return {
          status: 200,
          body: [
            githubIssue("org/h-repo", 1, "H 新しい題名 1"),
            githubIssue("org/h-repo", 2, "H 新しい題名 2"),
          ],
        };
      }
      if (serveM && request.url.startsWith(`${M_ISSUES}?`)) {
        return { status: 200, body: [gitlabIssue("group/p-lab", 1, "P 新しい課題")] };
      }
      if (serveM && request.url.startsWith(M_MRS)) {
        // 元のサービスでは、3つ目のマージリクエストが消えている
        return { status: 200, body: [gitlabMergeRequest("group/p-lab", 2, "P 新しい MR")] };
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
    const calls = api.requests.filter((r) => r.url.startsWith(`${H_ISSUES}?`));
    assert.equal(calls.length, 1);
    const query = new URL(`http://x${calls[0]?.url ?? ""}`).searchParams;
    assert.equal(query.get("sort"), "created");
    assert.equal(query.get("direction"), "asc");
    assert.equal(query.has("since"), false);
    // 書き込みはしない。POST は、状態を読む GraphQL の query だけ
    assert.ok(
      api.requests.every(
        (r) => r.method === "GET" || (r.method === "POST" && r.url.includes("/api/graphql")),
      ),
    );
    await board.close();
  });

  it("元で消えたマージリクエストが画面から消え、課題とマージリクエストの両方を古い順に頼む(FR-006)", async () => {
    await selectRow("案件P");
    const before = await enterBoard("案件P");
    assert.equal((await before.titles()).length, 3);
    await before.close();

    serveM = true;
    const start = api.requests.length;
    await runRefetchAll();
    const board = await enterBoard("案件P");
    await board.waitUntil(
      async () => (await board.titles()).includes("P 新しい MR"),
      "全部取り直しの結果が画面に出ませんでした",
    );
    assert.deepEqual((await board.titles()).sort(), ["P 新しい MR", "P 新しい課題"]);
    for (const path of [M_ISSUES, M_MRS]) {
      const calls = api.requests.slice(start).filter((r) => r.url.startsWith(path));
      assert.equal(calls.length, 1);
      const query = new URL(`http://x${calls[0]?.url ?? ""}`).searchParams;
      assert.equal(query.get("sort"), "asc");
      assert.equal(query.has("updated_after"), false);
    }
    await board.close();
  });
});
