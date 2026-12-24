import assert from "node:assert/strict";
import {
  githubIssue,
  githubPullRequest,
  gitlabIssue,
  gitlabMergeRequest,
  startFakeApi,
} from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterBoard, selectRow } from "../support/ui";

const GITHUB_ISSUES = "/api/v3/repos/org/o-repo/issues";
const GITLAB_ISSUES = "/api/v4/projects/group%2Fo-lab/issues";
const GITLAB_MRS = "/api/v4/projects/group%2Fo-lab/merge_requests";

describe("switch-task-view/list-pull-requests-only", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS), (request) => {
      if (request.url.startsWith(`${GITHUB_ISSUES}?`)) {
        return {
          status: 200,
          body: [
            githubIssue("org/o-repo", 1, "O 課題"),
            githubPullRequest("org/o-repo", 2, "O PR 下書き", { draft: true }),
            githubPullRequest("org/o-repo", 3, "O PR マージ済み", {
              state: "closed",
              mergedAt: "2026-12-10T00:00:00Z",
            }),
            githubPullRequest("org/o-repo", 4, "O PR 閉じた", { state: "closed" }),
          ],
        };
      }
      if (request.url.startsWith(`${GITLAB_ISSUES}?`)) {
        return { status: 200, body: [gitlabIssue("group/o-lab", 1, "O GitLab 課題")] };
      }
      if (request.url.startsWith(GITLAB_MRS)) {
        return { status: 200, body: [gitlabMergeRequest("group/o-lab", 2, "O MR")] };
      }
      return undefined;
    });
  });
  after(async () => {
    await api.close();
  });

  it("課題と PR と MR が混ざり、種類と状態が文字で出て、マージ済みと閉じたものが後ろに並ぶ(FR-008、FR-009)", async () => {
    await selectRow("案件O");
    const board = await enterBoard("案件O");
    await board.click("button.refresh");
    await board.waitUntil(
      async () => (await board.titles()).length === 6,
      "更新の結果が画面に出ませんでした",
    );

    const titles = await board.titles();
    const kinds = (await board.text("td.kind")).split("\n");
    const statuses = (await board.text("tbody tr td:nth-child(5)")).split("\n");
    const rows = new Map(titles.map((title, i) => [title, [kinds[i], statuses[i]]]));
    assert.deepEqual(rows.get("O 課題"), ["課題", "open"]);
    assert.deepEqual(rows.get("O PR 下書き"), ["PR", "draft"]);
    assert.deepEqual(rows.get("O PR マージ済み"), ["PR", "マージ済み"]);
    assert.deepEqual(rows.get("O PR 閉じた"), ["PR", "closed"]);
    assert.deepEqual(rows.get("O GitLab 課題"), ["課題", "opened"]);
    assert.deepEqual(rows.get("O MR"), ["MR", "opened"]);
    // マージ済みと閉じたものは、完了していないものより後ろ
    // 並びの順は問わないので、文字の順に並べてから比べる(「マ」は「閉」より前)
    assert.deepEqual(titles.slice(4).sort(), ["O PR マージ済み", "O PR 閉じた"]);
    await board.close();
  });
});
