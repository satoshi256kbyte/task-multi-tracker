import assert from "node:assert/strict";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterBoard, selectRow } from "../support/ui";

/** 折れ線の点の数 */
async function pointCount(
  board: Awaited<ReturnType<typeof enterBoard>>,
  selector: string,
): Promise<number> {
  const points = (await board.attribute(selector, "points")) ?? "";
  return points.split(" ").filter((p) => p !== "").length;
}

describe("switch-task-view/see-burndown-chart", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("残りの課題の件数の実線と理想の線が出る。課題だけを数え、今日で実線が止まり、みなした件数を注記する(SC-001〜SC-003)", async () => {
    await selectRow("案件BD");
    const board = await enterBoard("案件BD", { view: "initial" });
    // 開いた直後はガントチャート
    assert.equal(await board.has(".gantt"), true);

    await board.click("button.view-burndown");
    assert.equal(await board.has("table"), false);
    assert.equal(await board.has("svg.burndown-chart"), true);
    // 凡例は文字で出す(色だけで区別しない)
    const legend = await board.text(".burndown-legend");
    assert.ok(legend.includes("実際の残り") && legend.includes("理想"));
    // 課題は4件。PR と MR は数えない。完了の2件(完了日あり、完了日なし)を引いて、今日の残りは2件
    const label = (await board.attribute("svg.burndown-chart", "aria-label")) ?? "";
    assert.ok(label.includes("総件数 4 件"), label);
    assert.ok(label.includes("今日の残り 2 件"), label);
    // 期間は開始日(9日前)から期限(10日後)までの20日。実線は今日まで(10日分)で止まり、理想の線は最後まで続く
    assert.equal(await pointCount(board, ".burndown-ideal"), 20);
    assert.equal(await pointCount(board, ".burndown-actual"), 10);
    // 完了日が取れず、最後に更新された日に完了したとみなした課題は1件
    assert.equal(
      await board.text(".burndown-note"),
      "完了日が取れないため、最後に更新された日に完了したとみなした課題: 1件",
    );
    await board.close();
    assert.equal(api.requests.length, 0);
  });

  it("期限のある課題がない案件(案件K)は、チャートの代わりに理由の文を出す", async () => {
    await selectRow("案件K");
    const board = await enterBoard("案件K");
    await board.click("button.view-burndown");
    assert.equal(await board.has("svg.burndown-chart"), false);
    assert.equal(
      await board.text(".burndown-none"),
      "期限のある課題がないため、期間が決まりません",
    );
    await board.close();
    assert.equal(api.requests.length, 0);
  });
});
