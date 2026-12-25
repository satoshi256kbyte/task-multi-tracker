import assert from "node:assert/strict";
import { githubIssue, startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterBoard, selectRow } from "../support/ui";

const ISSUES = "/api/v3/repos/org/y-repo/issues";

describe("refresh-project-tasks/refresh-with-a-project-token", () => {
  let api: FakeApi;
  before(async () => {
    // 受けたトークンで課題の題名を変え、どのトークンで取りに来たかを画面で見分ける
    api = await startFakeApi(Object.values(FAKE_API_PORTS), (request) => {
      if (!request.url.startsWith(`${ISSUES}?`)) return undefined;
      const title =
        request.headers["authorization"] === "Bearer e2e-github-token-acme"
          ? "Y 案件のトークン"
          : "Y 共通のトークン";
      return { status: 200, body: [githubIssue("org/y-repo", 1, title)] };
    });
  });
  after(async () => {
    await api.close();
  });

  async function refreshAndRead(projectName: string): Promise<string[]> {
    await selectRow(projectName);
    const board = await enterBoard(projectName);
    await board.click("button.refresh");
    await board.waitUntil(async () => (await board.titles()).length > 0, "課題が出ませんでした");
    const titles = await board.titles();
    await board.close();
    return titles;
  }

  it("キーなしは共通、キーありは _<キー> 付き、_<キー> 付きがなければ共通を使い、課題が混ざらない(FR-001、FR-002、FR-005)", async () => {
    assert.deepEqual(await refreshAndRead("案件Y"), ["Y 共通のトークン"]);
    assert.deepEqual(await refreshAndRead("案件Z"), ["Y 案件のトークン"]);
    assert.deepEqual(await refreshAndRead("案件Z2"), ["Y 共通のトークン"]);
    // 案件Y を開き直しても、案件Z の課題は混ざらない(控えが案件ごとに分かれる)
    assert.deepEqual(await refreshAndRead("案件Y"), ["Y 共通のトークン"]);

    const tokens = api.requests
      .filter((r) => r.url.startsWith(`${ISSUES}?`))
      .map((r) => r.headers["authorization"]);
    assert.ok(tokens.includes("Bearer e2e-github-token-acme"));
    assert.ok(tokens.includes("Bearer e2e-github-token"));
  });
});
