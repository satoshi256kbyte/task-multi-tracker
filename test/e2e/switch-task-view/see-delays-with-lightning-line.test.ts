import assert from "node:assert/strict";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterBoard, selectRow } from "../support/ui";
import type { Board } from "../support/ui";

/** 線の座標(0〜100 の横の位置)を、行の順に読む */
async function lineXs(board: Board): Promise<number[]> {
  const points = (await board.attribute(".lightning-line polyline", "points")) ?? "";
  return points
    .split(" ")
    .filter((p) => p !== "")
    .map((p) => Number(p.split(",")[0]));
}

/** 今日の縦線の横の位置(%)を読む */
async function todayX(board: Board): Promise<number> {
  const style = (await board.attribute(".gantt-today", "style")) ?? "";
  const match = /left:\s*([\d.]+)%/.exec(style);
  assert.ok(match?.[1] !== undefined, `今日の縦線の位置が読めません: ${style}`);
  return Number(match[1]);
}

describe("switch-task-view/see-delays-with-lightning-line", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("遅れで線が曲がり「遅れ n 日」が出る。遅れが大きいほど深く曲がる(US1-1、US1-4)", async () => {
    await selectRow("案件L");
    const board = await enterBoard("案件L");
    await board.click("button.view-gantt");
    const today = await todayX(board);
    const xs = await lineXs(board);
    assert.equal(xs.length, 4);
    assert.ok(xs.every((x) => Number.isFinite(x)));
    const [deep, shallow, ...onTime] = [...xs].sort((a, b) => a - b);
    assert.ok(deep !== undefined && shallow !== undefined);
    // 遅れの2件は今日の縦線より左。遅れが大きい方がより左
    assert.ok(deep < shallow, "遅れが大きいほど深く曲がる");
    assert.ok(shallow < today, "遅れは今日の縦線より左に曲がる");
    // 完了と期限内は、今日の縦線の上
    for (const x of onTime) assert.ok(Math.abs(x - today) < 0.001);
    const late = (await board.text(".lightning-late")).split("\n").sort();
    assert.deepEqual(late, ["遅れ 10 日", "遅れ 3 日"]);
    await board.close();
    assert.equal(api.requests.length, 0);
  });

  it("完了と期限が今日以降だけなら、線は曲がらず、遅れの文字は出ない(US1-2)", async () => {
    await selectRow("案件M");
    const board = await enterBoard("案件M");
    await board.click("button.view-gantt");
    const today = await todayX(board);
    const xs = await lineXs(board);
    assert.equal(xs.length, 3);
    for (const x of xs) assert.ok(Math.abs(x - today) < 0.001, "曲がらない");
    assert.equal(await board.has(".lightning-late"), false);
    await board.close();
    assert.equal(api.requests.length, 0);
  });
  it("切り替えで線と文字が消え、今日の縦線が残る。通信は0回。開き直すと線が出る(US2-1、US2-2)", async () => {
    await selectRow("案件L");
    let board = await enterBoard("案件L");
    await board.click("button.view-gantt");
    assert.equal(await board.has(".lightning-line"), true);
    await board.click("button.lightning-toggle");
    assert.equal(await board.has(".lightning-line"), false);
    assert.equal(await board.has(".lightning-late"), false);
    assert.equal(await board.has(".gantt-today"), true);
    assert.equal(await board.has(".gantt-bar, .gantt-due-only"), true);
    await board.close();
    assert.equal(api.requests.length, 0);
    await selectRow("案件L");
    board = await enterBoard("案件L");
    await board.click("button.view-gantt");
    assert.equal(await board.has(".lightning-line"), true);
    await board.close();
  });

  it("一覧では線も切り替えも出ず、ガントに戻すと状態のまま出る(US2-3)", async () => {
    await selectRow("案件L");
    const board = await enterBoard("案件L");
    await board.click("button.view-gantt");
    await board.click("button.lightning-toggle");
    await board.click("button.view-list");
    assert.equal(await board.has(".lightning-line"), false);
    assert.equal(await board.has("button.lightning-toggle"), false);
    await board.click("button.view-gantt");
    assert.equal(await board.has(".lightning-line"), false);
    assert.equal(await board.has("button.lightning-toggle"), true);
    await board.close();
    assert.equal(api.requests.length, 0);
  });
});
