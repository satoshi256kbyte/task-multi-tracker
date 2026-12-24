import assert from "node:assert/strict";
import { githubIssue, gitlabIssue, gitlabMergeRequest, startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { readCache } from "../support/fixture";
import { enterBoard, runRefetchAll, selectRow } from "../support/ui";

const J_ISSUES = "/api/v3/repos/org/j-repo/issues";
const J_COMMENTS = "/api/v3/repos/org/j-repo/issues/comments";
const J_COMMENT_AT = "2026-12-20T00:00:00Z";
const LAST_PAGE = 21;
const N_ISSUES = "/api/v4/projects/group%2Fn-lab/issues";
const N_MRS = "/api/v4/projects/group%2Fn-lab/merge_requests";
// 課題はちょうど20ページで終わる(1ページ100件。最後のページだけ少ない)。上限は合計で数えるので、マージリクエストは2回目に取る
const N_ISSUE_PAGES = 20;

// 差し替えた偽の API の範囲: GitHub の j-repo の課題とコメント、GitLab の n-lab の課題と MR。GitLab のコメントの取得(GraphQL)は 404 で、何も足さない
describe("refetch-all-tasks/refetch-in-several-rounds", () => {
  let api: FakeApi;
  // 全部取り直しはすべての案件を取りに行く。1つ目のテストの間は 案件N に答えず(404)、控えを前回のままにする
  let serveN = false;
  let start = 0;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS), (request) => {
      if (request.url.startsWith(`${J_COMMENTS}?`)) {
        // 20番の課題のコメントに、19番への参照がある。文は控えに残らない
        return {
          status: 200,
          body: [
            {
              issue_url: `http://127.0.0.1:18081/api/v3/repos/org/j-repo/issues/20`,
              updated_at: J_COMMENT_AT,
              body: "ひみつのコメント #19",
            },
          ],
        };
      }
      if (request.url.startsWith(`${J_ISSUES}?`)) {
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
      if (serveN && request.url.startsWith(`${N_ISSUES}?`)) {
        const page = Number(new URL(`http://x${request.url}`).searchParams.get("page") ?? "1");
        const count = page < N_ISSUE_PAGES ? 100 : 3;
        return {
          status: 200,
          body: Array.from({ length: count }, (_, i) =>
            gitlabIssue("group/n-lab", page * 1000 + i, `N 課題 ${String(page)}-${String(i)}`),
          ),
        };
      }
      if (serveN && request.url.startsWith(N_MRS)) {
        return { status: 200, body: [gitlabMergeRequest("group/n-lab", 1, "N 新しい MR")] };
      }
      return undefined;
    });
  });
  after(async () => {
    await api.close();
  });

  const commentCalls = (): string[] =>
    api.requests.filter((r) => r.url.startsWith(`${J_COMMENTS}?`)).map((r) => r.url);

  const pagesOf = (): number[] =>
    api.requests
      .filter((r) => r.url.startsWith(`${J_ISSUES}?`))
      .map((r) => Number(new URL(`http://x${r.url}`).searchParams.get("page")));

  it("1回目は「まだあります」、2回目に続きから取れ、最後に消えた課題が外れる(FR-017)", async () => {
    await selectRow("案件J");
    const first = await enterBoard("案件J");
    await first.close();

    // 通知は、ほかの案件の通知と重なって読みにくいので、課題の画面に出る「取りきれていない」で確かめる
    await runRefetchAll();
    const board = await enterBoard("案件J");
    await board.waitUntil(
      async () => (await board.titles()).includes("J 課題 20"),
      "1回目の結果が画面に出ませんでした",
    );
    assert.ok((await board.text(".incomplete")).includes("全部取り直す"));
    // 取れた分は新しくなり、まだ取れていない課題は前回のまま残る
    const titles = await board.titles();
    assert.ok(titles.includes("J 元で消えた課題"));
    assert.ok(!titles.includes("J 課題 21"));
    assert.equal(pagesOf().length, 20);
    // US2-5: 1回目のコメントは最初から読み(since なし)、20番の課題に参照が付く。コメントの文は控えにない
    assert.equal(commentCalls().length, 1);
    assert.ok(!commentCalls()[0]?.includes("since="));
    const cacheOne = await readCache();
    const sourceOne = cacheOne.sources["github:127.0.0.1:18081/org/j-repo"];
    assert.ok(sourceOne);
    assert.deepEqual(sourceOne.tasks.find((t) => t.id.endsWith("#20"))?.commentRefs, [
      "github:127.0.0.1:18081/org/j-repo#19",
    ]);
    assert.equal(sourceOne.commentsSince, J_COMMENT_AT);
    assert.ok(!JSON.stringify(cacheOne).includes("ひみつのコメント"));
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
    // US2-5: 2回目のコメントは、覚えた位置から続けて読む
    assert.equal(commentCalls().length, 2);
    assert.ok(commentCalls()[1]?.includes(`since=${encodeURIComponent(J_COMMENT_AT)}`));
    await again.close();
  });

  const pagesIn = (path: string): number[] =>
    api.requests
      .slice(start)
      .filter((r) => r.url.startsWith(path))
      .map((r) => Number(new URL(`http://x${r.url}`).searchParams.get("page")));

  it("GitLab は課題を取り終えたところで止まり、2回目はマージリクエストの途中から続く(FR-006)", async () => {
    await selectRow("案件N");
    const first = await enterBoard("案件N");
    await first.close();

    serveN = true;
    start = api.requests.length;
    await runRefetchAll();
    const board = await enterBoard("案件N");
    await board.waitUntil(
      async () => board.has(".incomplete"),
      "1回目の結果が画面に出ませんでした",
    );
    // 課題で20ページに届いたので、マージリクエストはまだ取らず、前回の分が残る
    assert.ok((await board.text(".incomplete")).includes("全部取り直す"));
    assert.equal(pagesIn(N_ISSUES).length, N_ISSUE_PAGES);
    assert.equal(pagesIn(N_MRS).length, 0);
    assert.ok((await board.titles()).includes("N 元で消えた MR"));
    await board.close();

    // 2回目は課題を取り直さず、マージリクエストの最初のページから取る
    await runRefetchAll();
    const again = await enterBoard("案件N");
    await again.waitUntil(
      async () => (await again.titles()).includes("N 新しい MR"),
      "2回目の結果が画面に出ませんでした",
    );
    assert.equal(pagesIn(N_ISSUES).length, N_ISSUE_PAGES);
    assert.deepEqual(pagesIn(N_MRS), [1]);
    assert.ok(!(await again.titles()).includes("N 元で消えた MR"));
    assert.equal(await again.has(".incomplete"), false);
    await again.close();
  });
});
