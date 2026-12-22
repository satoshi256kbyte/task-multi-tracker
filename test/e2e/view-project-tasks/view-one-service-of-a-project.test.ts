import assert from "node:assert/strict";
import { PROJECT_A_TITLES } from "../support/fixture";
import { enterBoard, selectRow } from "../support/ui";

describe("view-project-tasks/view-one-service-of-a-project", () => {
  it("サービスの課題だけが出て、印を付けると他のサービスの課題が足される(FR-002)", async () => {
    await selectRow("案件A", "GitLab");
    const board = await enterBoard("案件A");
    assert.deepEqual(await board.titles(), ["GitLab 課題"]);

    // 印は Backlog、GitHub、GitLab の順。Backlog を付ける
    await board.click(".service-marks input[type=checkbox]", 0);
    assert.deepEqual(await board.titles(), ["GitLab 課題", "Backlog 課題"]);
    await board.close();
  });

  it("サービスの印を全部付けると、案件の全部と同じ課題が出る", async () => {
    await selectRow("案件A", "GitLab");
    const board = await enterBoard("案件A");
    await board.click(".service-marks input[type=checkbox]", 0);
    await board.click(".service-marks input[type=checkbox]", 1);
    assert.deepEqual(await board.titles(), PROJECT_A_TITLES);
    await board.close();
  });
});
