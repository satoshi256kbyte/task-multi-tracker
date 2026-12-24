// 開いてよい URL の判定(控えにある id、https://、取得元と同じホストとポート)は、
// ユニットテスト test/unit/open-task.test.ts で確かめる。
// VS Code は 127.0.0.1 の URL を確認なしでブラウザに渡すため、E2E では、ブラウザに渡ったかは見ない。
// ここでは、題名を押す操作が通り、画面が壊れず、外部への通信が起きないことを見る。
import assert from "node:assert/strict";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterBoard, selectRow } from "../support/ui";

describe("open-original-task/open-a-task-in-its-service", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("題名を押しても画面は壊れず、課題を取りに行かない(FR-009)", async () => {
    await selectRow("案件K");
    const board = await enterBoard("案件K");
    // 課題と PR のどちらの題名を押しても、画面は壊れない(FR-013)
    await board.click("td.title button", 0);
    await board.click("td.title button", 1);
    await board.close();

    const again = await enterBoard("案件K");
    assert.deepEqual(await again.titles(), ["K 開く課題", "K 開く PR"]);
    await again.close();
    assert.equal(api.requests.length, 0);
  });
});
