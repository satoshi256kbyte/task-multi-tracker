import assert from "node:assert/strict";
import { githubIssue, startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterBoard, runRefetchAll, selectRow, waitForNotification } from "../support/ui";

const J_ISSUES = "/api/v3/repos/org/j-repo/issues";
const LAST_PAGE = 21;

describe("refetch-all-tasks/refetch-in-several-rounds", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS), (request) => {
      if (request.url.startsWith(J_ISSUES)) {
        // 1ページに1件。21ページまであり、20ページの上限で1回目は止まる
        const page = Number(new URL(`http://x${request.url}`).searchParams.get("page") ?? "1");
        return {
          status: 200,
          body: [githubIssue("org/j-repo", page, `J 課題 ${String(page)}`)],
          headers:
            page < LAST_PAGE
              ? {
                  Link: `<http://127.0.0.1:18081${J_ISSUES}?page=${String(page + 1)}>; rel="next"`,
                }
              : {},
        };
      }
      return undefined;
    });
  });
  after(async () => {
    await api.close();
  });

  const pagesOf = (): number[] =>
    api.requests
      .filter((r) => r.url.startsWith(J_ISSUES))
      .map((r) => Number(new URL(`http://x${r.url}`).searchParams.get("page")));

  it("1回目は「まだあります」、2回目に続きから取れ、最後に消えた課題が外れる(FR-017)", async () => {
    await selectRow("案件J");
    const first = await enterBoard("案件J");
    await first.close();

    await runRefetchAll();
    const note = await waitForNotification("まだあります", "続きがあることの通知が出ませんでした");
    assert.ok(note.includes("もう一度、全部取り直すを押してください"));
    const board = await enterBoard("案件J");
    await board.waitUntil(
      async () => (await board.titles()).includes("J 課題 20"),
      "1回目の結果が画面に出ませんでした",
    );
    // 取れた分は新しくなり、まだ取れていない課題は前回のまま残る
    const titles = await board.titles();
    assert.ok(titles.includes("J 元で消えた課題"));
    assert.ok(!titles.includes("J 課題 21"));
    assert.equal(pagesOf().length, 20);
    await board.close();

    // 2回目は、止まったページの1つ前(20ページ目)から続ける
    await runRefetchAll();
    const again = await enterBoard("案件J");
    await again.waitUntil(
      async () => (await again.titles()).includes("J 課題 21"),
      "2回目の結果が画面に出ませんでした",
    );
    assert.ok(!(await again.titles()).includes("J 元で消えた課題"));
    assert.equal((await again.titles()).length, 21);
    assert.deepEqual(pagesOf().slice(20), [20, 21]);
    await again.close();
  });
});
