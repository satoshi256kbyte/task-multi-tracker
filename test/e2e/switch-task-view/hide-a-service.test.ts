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
import { PROJECT_A_TITLES, projectATaskCount, readCache } from "../support/fixture";
import { enterBoard, selectRow } from "../support/ui";

describe("switch-task-view/hide-a-service", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("サービスの印を外すとそのサービスの課題が消え、保存した課題は減らない(SC-002)", async () => {
    const saved = projectATaskCount(await readCache());
    await selectRow("案件A");
    const board = await enterBoard("案件A");

    // 印は Backlog、GitHub、GitLab の順。GitHub を外す
    await board.click(".service-marks input[type=checkbox]", 1);
    assert.deepEqual(await board.titles(), ["GitLab 課題", "Backlog 課題"]);

    // ガントでも同じ課題だけが残る
    await board.click("button.view-gantt");
    assert.deepEqual((await board.text(".gantt-row .task-link")).split("\n"), [
      "GitLab 課題",
      "Backlog 課題",
    ]);

    // バーンダウンチャートでも、外したサービスの課題は総件数に数えない(FR-008)
    await board.click("button.view-burndown");
    const label = async (): Promise<string> =>
      (await board.attribute("svg.burndown-chart", "aria-label")) ?? "";
    assert.ok((await label()).includes("総件数 2 件"), await label());

    await board.click(".service-marks input[type=checkbox]", 1);
    assert.ok((await label()).includes("総件数 5 件"), await label());
    await board.click("button.view-list");
    assert.deepEqual(await board.titles(), PROJECT_A_TITLES);
    await board.close();

    assert.equal(projectATaskCount(await readCache()), saved);
    assert.equal(api.requests.length, 0);
  });
});

describe("switch-task-view/hide-a-service(ガントの案内)", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS), (request) => {
      if (request.url.startsWith("/api/v3/repos/org/o-repo/issues")) {
        return {
          status: 200,
          body: [
            githubIssue("org/o-repo", 1, "O 課題"),
            githubPullRequest("org/o-repo", 2, "O PR 下書き", { draft: true }),
            githubPullRequest("org/o-repo", 3, "O PR 閉じた", { state: "closed" }),
          ],
        };
      }
      if (request.url.startsWith("/api/v4/projects/group%2Fo-lab/issues")) {
        return { status: 200, body: [gitlabIssue("group/o-lab", 1, "O GitLab 課題")] };
      }
      if (request.url.startsWith("/api/v4/projects/group%2Fo-lab/merge_requests")) {
        return { status: 200, body: [gitlabMergeRequest("group/o-lab", 2, "O MR")] };
      }
      return undefined;
    });
  });
  after(async () => {
    await api.close();
  });

  it("ガントに PR と MR は出ず、案内の数は見せているサービスの数。印を外すと数が減る(FR-010)", async () => {
    await selectRow("案件O");
    const board = await enterBoard("案件O");
    await board.click("button.refresh");
    await board.waitUntil(
      async () => (await board.titles()).length === 5,
      "更新の結果が画面に出ませんでした",
    );
    await board.click("button.view-gantt");
    assert.deepEqual((await board.text(".gantt-row .task-link")).split("\n").sort(), [
      "O GitLab 課題",
      "O 課題",
    ]);
    assert.equal(
      await board.text(".branch-unlinked-note"),
      "ほかの PR と MR は一覧に出ています(3件)",
    );

    // 印は GitHub、GitLab の順。GitHub を外すと、残る MR の1件
    await board.click(".service-marks input[type=checkbox]", 0);
    assert.equal(
      await board.text(".branch-unlinked-note"),
      "ほかの PR と MR は一覧に出ています(1件)",
    );
    await board.close();
  });
});
