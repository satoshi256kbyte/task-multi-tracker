import assert from "node:assert/strict";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { PROJECT_A_TITLES } from "../support/fixture";
import { enterBoard, selectRow } from "../support/ui";

describe("switch-task-view/switch-between-gantt-and-list", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("ガントと一覧で同じ課題が並び、外部への通信は0回(SC-002)", async () => {
    await selectRow("案件A");
    const board = await enterBoard("案件A");
    assert.deepEqual(await board.titles(), PROJECT_A_TITLES);

    await board.click("button.view-gantt");
    assert.equal(await board.has("table"), false);
    assert.deepEqual((await board.text(".gantt-row .gantt-title")).split("\n"), PROJECT_A_TITLES);
    // PR も MR もないので、案内は出ない(FR-010)
    assert.equal(await board.has(".branch-unlinked-note"), false);

    await board.click("button.view-list");
    assert.deepEqual(await board.titles(), PROJECT_A_TITLES);
    await board.close();
    assert.equal(api.requests.length, 0);
  });
});
