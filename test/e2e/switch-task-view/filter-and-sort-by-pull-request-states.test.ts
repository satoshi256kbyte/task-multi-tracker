import assert from "node:assert/strict";
import {
  githubPullRequest,
  githubReviewNode,
  githubReviewsReply,
  isReviewQuery,
  startFakeApi,
} from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterBoard, selectRow } from "../support/ui";

const ISSUES = "/api/v3/repos/org/u-repo/issues";

// 札のボタンの並び: 下書き、承認済み、要修正、未承認、不明、CI ✓、CI ✗、CI …、競合
const BUTTON = { draft: 0, approved: 1, unapproved: 3, ciFailure: 6, conflict: 8 } as const;

describe("switch-task-view/filter-and-sort-by-pull-request-states", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS), (request) => {
      if (isReviewQuery(request)) {
        return githubReviewsReply([
          githubReviewNode(1, { reviews: ["APPROVED"], rollup: "SUCCESS" }),
          githubReviewNode(2, { rollup: "FAILURE" }),
          githubReviewNode(3, { reviews: ["APPROVED"], mergeable: "CONFLICTING" }),
        ]);
      }
      if (request.url.startsWith(`${ISSUES}?`)) {
        return {
          status: 200,
          body: [
            githubPullRequest("org/u-repo", 1, "U PR 承認"),
            githubPullRequest("org/u-repo", 2, "U PR CI 失敗"),
            githubPullRequest("org/u-repo", 3, "U PR 競合"),
          ],
        };
      }
      return undefined;
    });
  });
  after(async () => {
    await api.close();
  });

  it("札を選ぶと行が絞られ、件数は変わらず、札の順に並べられ、通信しない(US4、SC-007)", async () => {
    await selectRow("案件U");
    const board = await enterBoard("案件U");
    await board.click("button.refresh");
    await board.waitUntil(
      async () => (await board.titles()).length === 3,
      "更新の結果が画面に出ませんでした",
    );
    const counts = async (): Promise<string[]> => board.texts(".tag-filter .tag-count");
    // 下書き 0、承認済み 2、要修正 0、未承認 1、不明 0、CI ✓ 1、CI ✗ 1、CI … 0、競合 1
    assert.deepEqual(await counts(), ["0", "2", "0", "1", "0", "1", "1", "0", "1"]);
    assert.equal(
      await board.attribute(".tag-filter button", "aria-pressed", BUTTON.conflict),
      "false",
    );

    const before = api.requests.length;
    // 札の OR。件数は選んでも変わらない
    await board.click(".tag-filter button", BUTTON.conflict);
    await board.click(".tag-filter button", BUTTON.ciFailure);
    assert.deepEqual((await board.titles()).sort(), ["U PR CI 失敗", "U PR 競合"].sort());
    assert.deepEqual(await counts(), ["0", "2", "0", "1", "0", "1", "1", "0", "1"]);
    assert.equal(
      await board.attribute(".tag-filter button", "aria-pressed", BUTTON.conflict),
      "true",
    );
    // 0 件の札も選べて、選ぶと行が出ない
    await board.click(".tag-filter button", BUTTON.conflict);
    await board.click(".tag-filter button", BUTTON.ciFailure);
    await board.click(".tag-filter button", BUTTON.draft);
    assert.deepEqual(await board.titles(), []);
    await board.click(".tag-filter button", BUTTON.draft);
    assert.equal((await board.titles()).length, 3);

    // 札の順: 競合、CI ✗、承認済みの順
    await board.select(".sort-select", "tags");
    assert.deepEqual(await board.titles(), ["U PR 競合", "U PR CI 失敗", "U PR 承認"]);
    await board.select(".sort-select", "due");
    assert.equal((await board.titles()).length, 3);
    // 絞り込みと並びでは、外へ通信しない
    assert.equal(api.requests.length, before);
    await board.close();
  });
});
