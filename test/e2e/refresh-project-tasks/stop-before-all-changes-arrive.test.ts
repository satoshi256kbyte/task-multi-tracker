import assert from "node:assert/strict";
import { githubIssue, startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterBoard, selectRow } from "../support/ui";

const F_ISSUES = "/api/v3/repos/org/f-repo/issues";

describe("refresh-project-tasks/stop-before-all-changes-arrive", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS), (request) => {
      if (request.url.startsWith(`${F_ISSUES}?`)) {
        // 1ページに1件。どのページにも次がある(ページの上限の20に届く)
        const page = Number(new URL(`http://x${request.url}`).searchParams.get("page") ?? "1");
        return {
          status: 200,
          body: [githubIssue("org/f-repo", page, `F 課題 ${String(page)}`)],
          headers: {
            Link: `<http://127.0.0.1:18081${F_ISSUES}?state=all&per_page=100&page=${String(page + 1)}>; rel="next"`,
          },
        };
      }
      // GitLab は呼び出しが多すぎると断る
      if (request.url.startsWith("/api/v4/projects/group%2Ff-limit/issues")) return { status: 429 };
      return undefined;
    });
  });
  after(async () => {
    await api.close();
  });

  it("上限で止まった取得元は取れた分だけ入り時刻が進まず、429 は前回のまま残る(FR-015、FR-016)", async () => {
    await selectRow("案件F");
    const board = await enterBoard("案件F");
    await board.click("button.refresh");
    await board.waitUntil(
      async () => await board.has(".incomplete"),
      "取りきれていない表示が出ませんでした",
    );

    const titles = await board.titles();
    assert.ok(titles.includes("F 前回の課題"));
    assert.ok(titles.includes("F 課題 1"));
    assert.ok(titles.includes("F 課題 20"));
    assert.ok(titles.includes("F GitLab 前回の課題"));
    assert.equal(api.requests.filter((r) => r.url.startsWith(`${F_ISSUES}?`)).length, 20);

    assert.ok((await board.text(".incomplete")).includes("取りきれていません"));
    assert.ok((await board.text(".error")).includes("時間をおいて"));
    // どちらの取得元も、最後に取った時刻が進んでいない
    assert.ok((await board.text(".last-updated")).includes("2026/12/1 "));
    await board.close();
  });
});
