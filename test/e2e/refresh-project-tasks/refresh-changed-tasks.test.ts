import assert from "node:assert/strict";
import { githubIssueWithMilestone, startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { daysFromToday, OLD_FETCH, readCache } from "../support/fixture";
import { enterBoard, selectRow } from "../support/ui";

const GITHUB_ISSUES = "/api/v3/repos/org/d-repo/issues";
const GITLAB_ISSUES = "/api/v4/projects/group%2Fd-project/issues";
const GITLAB_MRS = "/api/v4/projects/group%2Fd-project/merge_requests";

describe("refresh-project-tasks/refresh-changed-tasks", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS), (request) => {
      if (request.url.startsWith(`${GITHUB_ISSUES}?`)) {
        return {
          status: 200,
          delayMs: 1500,
          body: [
            // 1つ目は完了した課題(完了日は昨日)。3つ目は完了していない課題
            githubIssueWithMilestone(
              "org/d-repo",
              1,
              "D 新しい題名",
              `${daysFromToday(-2)}T00:00:00Z`,
              { closedAt: `${daysFromToday(-1)}T10:00:00Z` },
            ),
            githubIssueWithMilestone(
              "org/d-repo",
              3,
              "D 追加された課題",
              `${daysFromToday(3)}T00:00:00Z`,
            ),
          ],
        };
      }
      if (request.url.startsWith(`${GITLAB_ISSUES}?`)) return { status: 200, body: [] };
      // 課題のあとにマージリクエストも取る。答えないと取得元の失敗になり、最終更新が進まない
      if (request.url.startsWith(GITLAB_MRS)) return { status: 200, body: [] };
      return undefined;
    });
  });
  after(async () => {
    await api.close();
  });

  it("変わった課題だけが入れ替わり、変わらない課題は残り、実行中の2回目は受け付けない(FR-004)", async () => {
    await selectRow("案件D");
    const board = await enterBoard("案件D");
    assert.deepEqual((await board.titles()).sort(), [
      "D GitLab 課題",
      "D 古い題名",
      "D 変わらない",
    ]);

    // 返事が遅いので、1回目の実行中に2回目を押す
    await board.click("button.refresh");
    await board.click("button.refresh");
    await board.waitUntil(
      async () => (await board.titles()).includes("D 追加された課題"),
      "更新の結果が画面に出ませんでした",
    );
    assert.deepEqual((await board.titles()).sort(), [
      "D GitLab 課題",
      "D 変わらない",
      "D 新しい題名",
      "D 追加された課題",
    ]);

    const githubCalls = api.requests.filter((r) => r.url.startsWith(`${GITHUB_ISSUES}?`));
    assert.equal(githubCalls.length, 1);
    // 前回の時刻以降だけを頼み、トークンは設定した環境変数の値を送る
    assert.ok(githubCalls[0]?.url.includes(`since=${encodeURIComponent(OLD_FETCH)}`));
    assert.equal(githubCalls[0]?.headers["authorization"], "Bearer e2e-github-token");
    // 読み取りだけ。GitLab のコメントの GraphQL(問い合わせだけ)は POST で呼ぶ
    assert.ok(
      api.requests.every(
        (r) => r.method === "GET" || (r.method === "POST" && r.url.includes("/api/graphql")),
      ),
    );
    assert.ok(!(await board.text(".last-updated")).includes("2026/12/1 "));

    // 完了日も取り込まれる。完了していない課題は空(FR-006)
    const closedAtOf = async (): Promise<Record<string, string | null>> =>
      Object.fromEntries(
        Object.values((await readCache()).sources)
          .flatMap((source) => source.tasks)
          .filter((task) => task.id.includes("/org/d-repo#"))
          .map((task) => [task.id, task.closedAt]),
      );
    await board.waitUntil(
      async () => (await closedAtOf())["github:127.0.0.1:18081/org/d-repo#1"] !== undefined,
      "控えに更新の結果が入りませんでした",
    );
    assert.deepEqual(await closedAtOf(), {
      "github:127.0.0.1:18081/org/d-repo#1": daysFromToday(-1),
      "github:127.0.0.1:18081/org/d-repo#2": null,
      "github:127.0.0.1:18081/org/d-repo#3": null,
    });
    // バーンダウンの残りにも出る。課題は4件(GitHub の3件と GitLab の1件)で、完了は1件
    await board.click("button.view-burndown");
    const label = (await board.attribute("svg.burndown-chart", "aria-label")) ?? "";
    assert.ok(label.includes("総件数 4 件") && label.includes("今日の残り 3 件"), label);
    await board.close();
  });
});
