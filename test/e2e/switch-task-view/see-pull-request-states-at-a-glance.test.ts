import assert from "node:assert/strict";
import {
  githubIssueWithMilestone,
  githubPullRequest,
  githubReviewNode,
  githubReviewsReply,
  gitlabMergeRequest,
  gitlabReviewNode,
  gitlabReviewsReply,
  isReviewQuery,
  startFakeApi,
} from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterBoard, selectRow } from "../support/ui";

const GITHUB_ISSUES = "/api/v3/repos/org/s-repo/issues";
const GITLAB_ISSUES = "/api/v4/projects/group%2Fs-lab/issues";
const GITLAB_MRS = "/api/v4/projects/group%2Fs-lab/merge_requests";
const ISSUE_1 = "http://127.0.0.1:18081/org/s-repo/issues/1";

// 差し替えた偽の API の範囲: GitHub の s-repo の課題と PR と状態、GitLab の s-lab の MR と状態だけ。コメントは 404
describe("switch-task-view/see-pull-request-states-at-a-glance", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS), (request) => {
      if (isReviewQuery(request)) {
        if (request.port === FAKE_API_PORTS.github) {
          // 7 番は返さない(読めなかったもの)
          return githubReviewsReply([
            githubReviewNode(2),
            githubReviewNode(3, { reviews: ["APPROVED"], rollup: "SUCCESS" }),
            githubReviewNode(4, { reviews: ["CHANGES_REQUESTED"], rollup: "FAILURE" }),
            githubReviewNode(5, {
              reviews: ["APPROVED"],
              rollup: "PENDING",
              mergeable: "CONFLICTING",
            }),
          ]);
        }
        return gitlabReviewsReply([gitlabReviewNode(1, { approvedBy: 1, pipeline: "SUCCESS" })]);
      }
      if (request.url.startsWith(`${GITHUB_ISSUES}?`)) {
        return {
          status: 200,
          body: [
            githubIssueWithMilestone("org/s-repo", 1, "S 課題", "2026-12-20T00:00:00Z"),
            githubPullRequest("org/s-repo", 2, "S PR 下書き", { draft: true }),
            githubPullRequest("org/s-repo", 3, "S PR 承認"),
            githubPullRequest("org/s-repo", 4, "S PR 要修正"),
            { ...githubPullRequest("org/s-repo", 5, "S PR 競合"), body: `対応: ${ISSUE_1}` },
            githubPullRequest("org/s-repo", 6, "S PR マージ済み", {
              state: "closed",
              mergedAt: "2026-12-10T00:00:00Z",
            }),
            githubPullRequest("org/s-repo", 7, "S PR 読めない"),
          ],
        };
      }
      if (request.url.startsWith(`${GITLAB_ISSUES}?`)) return { status: 200, body: [] };
      if (request.url.startsWith(GITLAB_MRS)) {
        return { status: 200, body: [gitlabMergeRequest("group/s-lab", 1, "S MR")] };
      }
      return undefined;
    });
  });
  after(async () => {
    await api.close();
  });

  it("アイコンと名前が出て、外への通信がない(US1-1〜US1-4)", async () => {
    await selectRow("案件S");
    const board = await enterBoard("案件S");
    await board.click("button.refresh");
    await board.waitUntil(
      async () => (await board.titles()).length === 8,
      "更新の結果が画面に出ませんでした",
    );
    // 並びは、完了していないもの、期限、id の順。課題、PR(2、3、4、5、7)、MR、マージ済み
    assert.deepEqual(await board.titles(), [
      "S 課題",
      "S PR 下書き",
      "S PR 承認",
      "S PR 要修正",
      "S PR 競合",
      "S PR 読めない",
      "S MR",
      "S PR マージ済み",
    ]);
    assert.equal(await board.attribute("tbody tr .icon-kind", "aria-label", 0), "GitHub の課題");
    assert.equal(
      await board.attribute("tbody tr .icon-kind", "aria-label", 1),
      "GitHub のプルリクエスト",
    );
    assert.equal(
      await board.attribute("tbody tr .icon-service", "title", 6),
      "GitLab のマージリクエスト",
    );
    // 種類とサービスの文字の列はない
    assert.equal(await board.has("td.kind"), false);
    // 通信は、ホストが 127.0.0.1 の偽の API だけ(外のサーバーへ画像などを取りに行かない)
    assert.ok(api.requests.every((r) => r.headers.host?.startsWith("127.0.0.1:")));
    await board.close();
  });

  it("開いている PR/MR にだけ札が出る(US2-1〜US2-7、SC-002)", async () => {
    const board = await enterBoard("案件S");
    const tags = async (row: number): Promise<string[]> => {
      const text = await board.text(`tbody tr:nth-child(${String(row)}) .tag`);
      return text === "" ? [] : text.split("\n");
    };
    assert.deepEqual(await tags(1), []);
    assert.deepEqual(await tags(2), ["下書き", "未承認"]);
    assert.deepEqual(await tags(3), ["承認済み", "CI ✓"]);
    assert.deepEqual(await tags(4), ["要修正", "CI ✗"]);
    assert.deepEqual(await tags(5), ["承認済み", "CI …", "競合"]);
    assert.deepEqual(await tags(6), ["不明"]);
    assert.deepEqual(await tags(7), ["承認済み", "CI ✓"]);
    assert.deepEqual(await tags(8), []);
    // 札は押せない(button ではない)
    assert.equal(await board.has("button.tag"), false);
    await board.close();
  });

  it("ガントの枝の行にも、一覧と同じ札が、札の順の上から2つと「+n」で出る(US5)", async () => {
    const board = await enterBoard("案件S");
    await board.click("button.view-gantt");
    assert.deepEqual((await board.text(".gantt-branch .branch-badges")).split("\n"), [
      "競合",
      "CI …",
      "+1",
    ]);
    assert.equal(
      await board.attribute(".gantt-branch .branch-badges", "title"),
      "競合、CI …、承認済み",
    );
    // ガントでは、札の絞り込みと並びは出ない
    assert.equal(await board.has(".tag-filter"), false);
    assert.equal(await board.has(".sort-select"), false);
    await board.close();
  });
});
