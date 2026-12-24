import assert from "node:assert/strict";
import {
  GRAPHQL_ERRORS,
  githubPullRequest,
  githubReviewNode,
  githubReviewsReply,
  isReviewQuery,
  startFakeApi,
} from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { readCache } from "../support/fixture";
import { enterBoard, runRefetchAll, selectRow } from "../support/ui";

const ISSUES = "/api/v3/repos/org/t-repo/issues";
const SOURCE = "github:127.0.0.1:18081/org/t-repo";

type Mode = "approved" | "failing" | "errors" | "merged";

describe("refresh-project-tasks/refresh-pull-request-states", () => {
  let api: FakeApi;
  let mode: Mode = "approved";
  before(async () => {
    // PR の更新の時刻は、どの回も同じ。状態だけが変わる
    api = await startFakeApi(Object.values(FAKE_API_PORTS), (request) => {
      if (isReviewQuery(request)) {
        if (mode === "errors") return GRAPHQL_ERRORS;
        return githubReviewsReply([
          mode === "approved"
            ? githubReviewNode(1, { reviews: ["APPROVED"], rollup: "SUCCESS" })
            : githubReviewNode(1, { rollup: "FAILURE" }),
        ]);
      }
      if (request.url.startsWith(`${ISSUES}?`)) {
        return {
          status: 200,
          body: [
            mode === "merged"
              ? githubPullRequest("org/t-repo", 1, "T PR", {
                  state: "closed",
                  mergedAt: "2026-12-10T00:00:00Z",
                })
              : githubPullRequest("org/t-repo", 1, "T PR"),
          ],
        };
      }
      return undefined;
    });
  });
  after(async () => {
    await api.close();
  });

  const refresh = async (
    board: Awaited<ReturnType<typeof enterBoard>>,
    expected: string[],
  ): Promise<void> => {
    await board.click("button.refresh");
    await board.waitUntil(
      async () => (await board.text("tbody tr .tag")).split("\n").join() === expected.join(),
      `札が ${expected.join("、")} になりませんでした`,
    );
  };

  it("更新の時刻が同じでも、更新のたびに札が変わる(SC-003)", async () => {
    await selectRow("案件T");
    const board = await enterBoard("案件T");
    // 控えの札(未承認、CI …)から始まる
    assert.equal(await board.text("tbody tr .tag"), ["未承認", "CI …"].join("\n"));
    mode = "approved";
    await refresh(board, ["承認済み", "CI ✓"]);
    mode = "failing";
    await refresh(board, ["未承認", "CI ✗"]);
    await board.close();
  });

  it("状態の取得だけが失敗しても、課題は残り、「不明」と最終更新、エラー行が1行出る(SC-004)", async () => {
    const board = await enterBoard("案件T");
    // 画面の最終更新は秒までなので、同じ秒の更新では変わらない。控えの時刻(ミリ秒まで)で比べる
    const before = (await readCache()).sources[SOURCE]?.fetchedAt ?? "";
    mode = "errors";
    await refresh(board, ["不明"]);
    assert.equal(await board.has(".error"), false);
    assert.equal(
      await board.text(".review-status-note"),
      "org/t-repo(127.0.0.1:18081): 一部の PR と MR の状態を読めていません(「不明」と出ています)。もう一度更新を押してください",
    );
    const after = (await readCache()).sources[SOURCE]?.fetchedAt ?? "";
    assert.ok(
      Date.parse(after) > Date.parse(before),
      `最終更新が進みませんでした: ${before} → ${after}`,
    );
    assert.ok((await board.text(".last-updated")).includes("最終更新"));
    // エラーの文面は画面に出ない
    assert.ok(!(await board.text("body")).includes("e2e-secret-graphql-message"));
    assert.deepEqual(await board.titles(), ["T PR"]);
    await board.close();
  });

  it("全部取り直しでも、状態を読み直す(SC-006)", async () => {
    mode = "approved";
    await runRefetchAll();
    const board = await enterBoard("案件T");
    await board.waitUntil(
      async () => (await board.text("tbody tr .tag")) === ["承認済み", "CI ✓"].join("\n"),
      "全部取り直しのあとに札が読み直されませんでした",
    );
    assert.equal(await board.has(".review-status-note"), false);
    await board.close();
  });

  it("マージされた PR の札は消える(US3-4)", async () => {
    const board = await enterBoard("案件T");
    mode = "merged";
    await board.click("button.refresh");
    await board.waitUntil(
      async () => !(await board.has("tbody tr .tag")),
      "マージされた PR の札が消えませんでした",
    );
    assert.equal(await board.text("tbody tr td:nth-child(3)"), "マージ済み");
    await board.close();
  });
});
