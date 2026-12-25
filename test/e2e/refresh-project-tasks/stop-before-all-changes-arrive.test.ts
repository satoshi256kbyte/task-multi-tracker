import assert from "node:assert/strict";
import {
  githubIssue,
  plainForbidden,
  rateLimitedForbidden,
  startFakeApi,
  tooManyRequests,
  withRateLimit,
} from "../../fake-api/server";
import type { FakeApi, FakeResponse } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterBoard, selectRow } from "../support/ui";

const F_ISSUES = "/api/v3/repos/org/f-repo/issues";
const V_ISSUES = "/api/v3/repos/org/v-repo/issues";
const X_ISSUES = "/api/v3/repos/org/x-repo/issues";

describe("refresh-project-tasks/stop-before-all-changes-arrive", () => {
  let api: FakeApi;
  // GitLab の断り方。テストごとに変える
  let gitlabAnswer: FakeResponse = tooManyRequests("gitlab", { retryAfterSeconds: 600 });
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
      // 1ページ目の返事の残りが 0。次のページ、コメント、状態は呼ばれないはず(FR-004)
      if (request.url.startsWith(`${V_ISSUES}?`)) {
        return withRateLimit(
          {
            status: 200,
            body: [githubIssue("org/v-repo", 1, "V 課題 1")],
            headers: {
              Link: `<http://127.0.0.1:18081${V_ISSUES}?state=all&per_page=100&page=2>; rel="next"`,
            },
          },
          "github",
          { remaining: 0 },
        );
      }
      // 待つ時間が長い 429。押すたびに呼ばれるはず(FR-007)
      if (request.url.startsWith(`${X_ISSUES}?`)) {
        return tooManyRequests("github", { retryAfterSeconds: 3600 });
      }
      // GitLab は呼び出しが多すぎるなどで断る
      if (request.url.startsWith("/api/v4/projects/group%2Ff-limit/issues")) return gitlabAnswer;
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
    // 429 に待つ秒数(600 秒)があるので、あと何分かが出る(FR-005、FR-006)
    assert.ok((await board.text(".error")).includes("あと 10 分"));
    // どちらの取得元も、最後に取った時刻が進んでいない
    assert.ok((await board.text(".last-updated")).includes("2026/12/1 "));
    await board.close();
  });

  it("403 で残りが 0 の取得元は上限として伝わり、前回のまま残る(FR-001、FR-002、FR-003)", async () => {
    gitlabAnswer = rateLimitedForbidden("gitlab");
    await selectRow("案件F");
    const board = await enterBoard("案件F");
    await board.click("button.refresh");
    await board.waitUntil(
      async () => (await board.text(".error")).includes("時間をおいて"),
      "上限の表示が出ませんでした",
    );

    const error = await board.text(".error");
    assert.ok(!error.includes("あと"));
    assert.ok((await board.titles()).includes("F GitLab 前回の課題"));
    await board.close();
  });

  it("残りも待つ秒数もない 403 は、上限ではなく権限の不足として伝わる(FR-002)", async () => {
    gitlabAnswer = plainForbidden("gitlab");
    await selectRow("案件F");
    const board = await enterBoard("案件F");
    await board.click("button.refresh");
    await board.waitUntil(
      async () => (await board.text(".error")).includes("期限切れか、権限が足りません"),
      "権限の不足の表示が出ませんでした",
    );

    const error = await board.text(".error");
    assert.ok(!error.includes("上限"));
    await board.close();
  });

  it("残り 0 の返事は中身を使い、次のページ、コメント、状態を呼ばず、時刻が進まない(FR-004)", async () => {
    await selectRow("案件V");
    const board = await enterBoard("案件V");
    // 偽の API は前のテストと共有なので、この更新の前からの増え方だけを見る
    const graphqlBefore = api.count((r) => r.url.startsWith("/api/graphql"));
    await board.click("button.refresh");
    await board.waitUntil(
      async () => await board.has(".incomplete"),
      "取りきれていない表示が出ませんでした",
    );

    const titles = await board.titles();
    assert.ok(titles.includes("V 課題 1"));
    assert.ok(titles.includes("V 前回の課題"));
    assert.equal(
      api.count((r) => r.url.startsWith(`${V_ISSUES}?`)),
      1,
    );
    assert.equal(
      api.count((r) => r.url.startsWith(`${V_ISSUES}/comments`)),
      0,
    );
    assert.equal(
      api.count((r) => r.url.startsWith("/api/graphql")),
      graphqlBefore,
    );
    assert.ok((await board.text(".last-updated")).includes("2026/12/1 "));
    await board.close();
  });

  it("同じ取得元を使う別の案件にも、その結果がそのまま出て、呼び出しは増えない(FR-011)", async () => {
    const before = api.count((r) => r.url.startsWith(`${V_ISSUES}?`));
    await selectRow("案件W");
    const board = await enterBoard("案件W");
    await board.waitUntil(
      async () => await board.has(".incomplete"),
      "取りきれていない表示が出ませんでした",
    );
    assert.ok((await board.titles()).includes("V 課題 1"));
    assert.equal(
      api.count((r) => r.url.startsWith(`${V_ISSUES}?`)),
      before,
    );
    await board.close();
  });

  it("待つ時間が残っていても、更新を押せば呼ぶ。自動では再試行しない(FR-007)", async () => {
    await selectRow("案件X");
    const board = await enterBoard("案件X");
    await board.click("button.refresh");
    await board.waitUntil(
      async () => (await board.text(".error")).includes("あと 60 分"),
      "あと何分かの表示が出ませんでした",
    );
    assert.equal(
      api.count((r) => r.url.startsWith(`${X_ISSUES}?`)),
      1,
    );
    await board.click("button.refresh");
    await board.waitUntil(
      () => Promise.resolve(api.count((r) => r.url.startsWith(`${X_ISSUES}?`)) === 2),
      "2回目の更新が呼ばれませんでした",
    );
    assert.ok((await board.titles()).includes("X 前回の課題"));
    await board.close();
  });
});
