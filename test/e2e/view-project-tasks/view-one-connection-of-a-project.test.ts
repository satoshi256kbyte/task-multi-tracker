import assert from "node:assert/strict";
import { PROJECT_A_TITLES } from "../support/fixture";
import { enterBoard, selectRow } from "../support/ui";

describe("view-project-tasks/view-one-connection-of-a-project", () => {
  it("取得元の課題だけが出て、サービスの印は出ず、「案件の全部を見る」で戻る(FR-019)", async () => {
    await selectRow("案件A", "GitHub", "org/front(127.0.0.1:18081)");
    const board = await enterBoard("案件A");
    assert.deepEqual(await board.titles(), ["GitHub front 課題", "GitHub front 完了"]);
    assert.equal(await board.has(".service-marks"), false);
    assert.equal(await board.text("button.show-all"), "案件の全部を見る");

    await board.click("button.show-all");
    assert.deepEqual(await board.titles(), PROJECT_A_TITLES);
    assert.equal(await board.has("button.show-all"), false);
    await board.close();
  });
});
