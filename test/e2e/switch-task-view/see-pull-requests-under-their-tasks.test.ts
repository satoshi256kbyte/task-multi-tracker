import assert from "node:assert/strict";
import {
  githubIssueWithMilestone,
  githubPullRequest,
  gitlabMergeRequest,
  startFakeApi,
} from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterBoard, selectRow } from "../support/ui";

const GITHUB_ISSUES = "/api/v3/repos/org/q-repo/issues";
const GITLAB_ISSUES = "/api/v4/projects/group%2Fq-lab/issues";
const GITLAB_MRS = "/api/v4/projects/group%2Fq-lab/merge_requests";

// 本文に書く課題の URL。偽の API のホストで書く(控えの id と同じ形になる)
const ISSUE_1 = "http://127.0.0.1:18081/org/q-repo/issues/1";
const ISSUE_2 = "http://127.0.0.1:18081/org/q-repo/issues/2";

describe("switch-task-view/see-pull-requests-under-their-tasks", () => {
  let api: FakeApi;
  before(async () => {
    // 差し替えた範囲: GitHub の q-repo の課題と PR、GitLab の q-lab の MR だけ。コメントの取得は 404 で、何も足さない
    api = await startFakeApi(Object.values(FAKE_API_PORTS), (request) => {
      if (request.url.startsWith(`${GITHUB_ISSUES}?`)) {
        return {
          status: 200,
          body: [
            githubIssueWithMilestone("org/q-repo", 1, "Q 近い課題", "2026-12-20T00:00:00Z"),
            githubIssueWithMilestone("org/q-repo", 2, "Q 遠い課題", "2026-12-30T00:00:00Z"),
            { ...githubPullRequest("org/q-repo", 3, "Q PR 近い"), body: `対応: ${ISSUE_1}` },
            { ...githubPullRequest("org/q-repo", 4, "Q PR 遠い"), body: `対応: ${ISSUE_2}` },
            {
              ...githubPullRequest("org/q-repo", 5, "Q PR マージ済み", {
                state: "closed",
                mergedAt: "2026-12-10T00:00:00Z",
              }),
              body: `対応: ${ISSUE_1}`,
            },
            githubPullRequest("org/q-repo", 6, "Q PR 単独"),
          ],
        };
      }
      if (request.url.startsWith(`${GITLAB_ISSUES}?`)) return { status: 200, body: [] };
      if (request.url.startsWith(GITLAB_MRS)) {
        return {
          status: 200,
          body: [
            {
              ...gitlabMergeRequest("group/q-lab", 2, "Q MR 両方"),
              description: `${ISSUE_1} と ${ISSUE_2}`,
            },
          ],
        };
      }
      return undefined;
    });
  });
  after(async () => {
    await api.close();
  });

  it("課題の下に枝が出る。期限が近い課題の枝が上で、2つの課題につながる MR は両方の下に出る(US1-1〜US1-6)", async () => {
    await selectRow("案件Q");
    const board = await enterBoard("案件Q");
    await board.click("button.refresh");
    await board.waitUntil(
      async () => (await board.titles()).length === 7,
      "更新の結果が画面に出ませんでした",
    );
    await board.click("button.view-gantt");

    const rows = ".gantt-row .task-link, .gantt-branch .task-link";
    // US1-1、US1-2、US1-3: 近い課題の枝が上。MR は両方の課題の下。枝は id の昇順
    assert.deepEqual((await board.text(rows)).split("\n"), [
      "Q 近い課題",
      "Q PR 近い",
      "Q MR 両方",
      "Q 遠い課題",
      "Q PR 遠い",
      "Q MR 両方",
    ]);
    // US1-1: 枝の行に棒はなく、アイコンに名前が付く。状態の GraphQL に答えないので、札は「不明」だけ
    assert.equal(await board.has(".gantt-branch .gantt-bar, .gantt-branch .gantt-due-only"), false);
    assert.equal(
      await board.attribute(".gantt-branch .icon-kind", "aria-label"),
      "GitHub のプルリクエスト",
    );
    assert.equal(
      await board.attribute(".gantt-branch .icon-service", "title"),
      "GitHub のプルリクエスト",
    );
    assert.equal((await board.texts(".gantt-branch .branch-badges"))[0], "不明");
    // 題名と本文だけでつながったので「コメントで言及」は出ない
    assert.equal(await board.has(".branch-comment-note"), false);

    // US1-4、US1-5: マージ済みと単独の PR は枝に出ず、一覧には出る。ガントの上に件数が出る
    assert.equal(
      await board.text(".branch-unlinked-note"),
      "ほかの PR と MR は一覧に出ています(2件)",
    );
    await board.click("button.view-list");
    const listed = await board.titles();
    assert.ok(listed.includes("Q PR マージ済み") && listed.includes("Q PR 単独"));
    await board.click("button.view-gantt");

    // US1-6: 印は GitHub、GitLab の順。GitLab を外すと MR の枝が隠れる
    await board.click(".service-marks input[type=checkbox]", 1);
    assert.deepEqual((await board.text(rows)).split("\n"), [
      "Q 近い課題",
      "Q PR 近い",
      "Q 遠い課題",
      "Q PR 遠い",
    ]);
    // GitLab を戻して GitHub を外すと、課題が消えるので、MR の枝も出ない
    await board.click(".service-marks input[type=checkbox]", 1);
    await board.click(".service-marks input[type=checkbox]", 0);
    assert.equal(await board.has(".gantt-branch"), false);
    await board.close();
  });
});
