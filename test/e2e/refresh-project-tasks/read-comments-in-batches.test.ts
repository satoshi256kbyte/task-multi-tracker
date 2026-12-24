import assert from "node:assert/strict";
import { githubIssueWithMilestone, githubPullRequest, startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { readCache } from "../support/fixture";
import { enterBoard, selectRow } from "../support/ui";

const ISSUES = "/api/v3/repos/org/r-repo/issues";
const COMMENTS = "/api/v3/repos/org/r-repo/issues/comments";
const ISSUE_1 = "http://127.0.0.1:18081/org/r-repo/issues/1";
const SECRET = "ひみつのコメント";
const LAST_PAGE = 21;
const NOTE = ".comment-status-note";
const NOTE_TEXT =
  "org/r-repo(127.0.0.1:18081): コメントを取りきれていません。もう一度更新を押すと、続きから読みます";

// 差し替えた偽の API の範囲: GitHub の r-repo の課題とコメントだけ。コメントは取得元ごとに1回の呼び出しで読み、
// 21ページ目にだけ、PR 2 から課題 1 への参照がある
describe("refresh-project-tasks/read-comments-in-batches", () => {
  let api: FakeApi;
  let failComments = true;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS), (request) => {
      if (request.url.startsWith(`${COMMENTS}?`)) {
        if (failComments) return { status: 429 };
        const query = new URL(`http://x${request.url}`).searchParams;
        // 続き(since あり)なら最後のページ。最初からなら20ページ読んだところで止まる
        if (query.has("since")) {
          return {
            status: 200,
            body: [
              {
                issue_url: `http://127.0.0.1:18081/api/v3/repos/org/r-repo/issues/2`,
                updated_at: "2026-12-31T00:00:00Z",
                body: `${SECRET} 対応: ${ISSUE_1}`,
              },
            ],
          };
        }
        const page = Number(query.get("page") ?? "1");
        return {
          status: 200,
          body: [
            {
              issue_url: `http://127.0.0.1:18081/api/v3/repos/org/r-repo/issues/1`,
              updated_at: `2026-12-${String(10 + page)}T00:00:00Z`,
              body: SECRET,
            },
          ],
          headers:
            page < LAST_PAGE
              ? {
                  Link: `<http://127.0.0.1:18081${COMMENTS}?page=${String(page + 1)}>; rel="next"`,
                }
              : {},
        };
      }
      if (request.url.startsWith(`${ISSUES}?`)) {
        return {
          status: 200,
          body: [
            githubIssueWithMilestone("org/r-repo", 1, "R 課題", "2026-12-30T00:00:00Z"),
            githubPullRequest("org/r-repo", 2, "R PR コメントだけ"),
          ],
        };
      }
      return undefined;
    });
  });
  after(async () => {
    await api.close();
  });

  const commentCalls = (): number =>
    api.requests.filter((r) => r.url.startsWith(`${COMMENTS}?`)).length;

  it("コメントが失敗しても課題は新しくなり、上限で案内が出て、もう一度押すと続きから読み、枝に「コメントで言及」が出る(US2-1、US2-3、US2-4、US2-6)", async () => {
    await selectRow("案件R");
    const board = await enterBoard("案件R");

    // US2-4: 429。課題は新しくなり、コメントの案内が出る
    await board.click("button.refresh");
    await board.waitUntil(
      async () => (await board.titles()).length === 2,
      "更新の結果が画面に出ませんでした",
    );
    assert.equal(commentCalls(), 1);
    assert.equal(await board.text(NOTE), NOTE_TEXT);
    assert.equal(await board.has(".error"), false);

    // US2-3: 上限(20ページ)で止まり、案内が出る。課題は呼び出し1回でコメントはまとめて読む
    failComments = false;
    await board.click("button.refresh");
    await board.waitUntil(
      () => Promise.resolve(commentCalls() === 21),
      "コメントの取得が終わりませんでした",
    );
    await board.waitUntil(async () => board.has(NOTE), "案内が画面に出ませんでした");
    assert.equal(await board.text(NOTE), NOTE_TEXT);
    await board.click("button.view-gantt");
    assert.equal(await board.has(".gantt-branch"), false);

    // US2-1、US2-3: もう一度押すと、続きから読み、枝と「コメントで言及」が出て、案内は消える
    await board.click("button.refresh");
    await board.waitUntil(
      () => Promise.resolve(commentCalls() === 22),
      "続きの取得が終わりませんでした",
    );
    await board.waitUntil(
      async () => board.has(".gantt-branch .branch-comment-note"),
      "枝が画面に出ませんでした",
    );
    assert.equal(await board.text(".gantt-branch .branch-comment-note"), "コメントで言及");
    assert.equal(await board.has(NOTE), false);
    const last = api.requests.filter((r) => r.url.startsWith(`${COMMENTS}?`)).at(-1);
    assert.ok(last?.url.includes(`since=${encodeURIComponent("2026-12-30T00:00:00Z")}`));

    // US2-6: 控えにも画面にも、コメントの文はない
    assert.ok(!(await board.text("body")).includes(SECRET));
    assert.ok(!JSON.stringify(await readCache()).includes(SECRET));
    await board.close();
  });
});
