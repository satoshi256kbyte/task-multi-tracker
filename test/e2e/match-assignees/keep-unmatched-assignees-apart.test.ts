import assert from "node:assert/strict";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterBoard, selectRow, showAssignees } from "../support/ui";

// 担当の列は左から6番目(種類の列のあと)
const ASSIGNEE_CELLS = "tbody tr td:nth-child(6)";

describe("match-assignees/keep-unmatched-assignees-apart", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("どの表記とも合わない担当者と記号だけの表記が、元の表記のまま出る(FR-005)", async () => {
    await selectRow("案件E");
    const board = await enterBoard("案件E");
    const names = (await board.text(ASSIGNEE_CELLS)).split("\n").sort();
    assert.deepEqual(names, ["$(rocket) Ghost", "--"]);
    await board.close();
  });

  it("コマンドの一覧で、記号だけの表記が他の人と混ざらず別の行に出る(FR-005)", async () => {
    const rows = await showAssignees();
    const dashes = rows.filter((r) => r.label === "--");
    assert.equal(dashes.length, 1);
    assert.equal(dashes[0]?.description, "");
    assert.equal(dashes[0].detail, "--(Backlog)");
    const ghost = rows.find((r) => r.label.includes("Ghost"));
    assert.equal(ghost?.description, "");
  });

  it("担当なしは空のまま出る(FR-006)", async () => {
    await selectRow("案件A");
    const board = await enterBoard("案件A");
    const names = (await board.text(ASSIGNEE_CELLS)).split("\n");
    assert.equal(names[names.length - 1], "");
    await board.close();
  });

  it("偽の API への通信が0回(FR-008)", () => {
    assert.equal(api.requests.length, 0);
  });
});
