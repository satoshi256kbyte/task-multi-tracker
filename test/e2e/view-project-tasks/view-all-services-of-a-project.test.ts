import assert from "node:assert/strict";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { PROJECT_A_TITLES } from "../support/fixture";
import { enterBoard, selectRow } from "../support/ui";

describe("view-project-tasks/view-all-services-of-a-project", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("3サービスの課題が決まった並び順で並び、最後に取った時刻が出る(FR-001、FR-013)", async () => {
    await selectRow("案件A");
    const board = await enterBoard("案件A");
    assert.deepEqual(await board.titles(), PROJECT_A_TITLES);
    assert.ok((await board.text(".last-updated")).includes("最終更新"));
    // 画面そのものの <script> は除き、描いた課題の中に script や img が入っていないことを見る
    assert.equal(await board.has("#root script, #root img"), false);
    await board.close();
    assert.equal(api.requests.length, 0);
  });
});
