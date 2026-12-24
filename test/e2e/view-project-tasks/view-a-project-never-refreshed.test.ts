import assert from "node:assert/strict";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterBoard, selectRow } from "../support/ui";

describe("view-project-tasks/view-a-project-never-refreshed", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  // legacy の回では、版 1 の控え(案件B の課題が1件入っている)で起動する。使われず、一度も更新していない状態になる(FR-011、SC-006)
  it("空の画面と更新を押すよう伝える文が出て、偽の API への通信が0回(FR-003、FR-011)", async () => {
    await selectRow("案件B");
    const board = await enterBoard("案件B");
    assert.deepEqual(await board.titles(), []);
    assert.ok((await board.text(".empty")).includes("更新を押してください"));
    assert.ok((await board.text(".last-updated")).includes("未取得の取得元があります"));
    await board.close();
    assert.equal(api.requests.length, 0);
  });
});
