import assert from "node:assert/strict";
import { startFakeApi } from "../../fake-api/server";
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
    assert.deepEqual((await board.text(".gantt-row .gantt-title")).split("\n"), [
      "GitLab 課題",
      "Backlog 課題",
    ]);

    await board.click(".service-marks input[type=checkbox]", 1);
    await board.click("button.view-list");
    assert.deepEqual(await board.titles(), PROJECT_A_TITLES);
    await board.close();

    assert.equal(projectATaskCount(await readCache()), saved);
    assert.equal(api.requests.length, 0);
  });
});
