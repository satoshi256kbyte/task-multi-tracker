import assert from "node:assert/strict";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterBoard, selectRow, showAssignees } from "../support/ui";

// 担当の列は左から6番目(種類の列のあと)
const ASSIGNEE_CELLS = "tbody tr td:nth-child(6)";

describe("match-assignees/match-by-similar-name", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("大文字小文字と記号だけ違う表記が、辞書順で最小の1人で出て、ツールチップに元の表記が出る(FR-004、FR-007)", async () => {
    await selectRow("案件D");
    const board = await enterBoard("案件D");
    const names = (await board.text(ASSIGNEE_CELLS)).split("\n").filter((n) => n !== "");
    assert.deepEqual(names, ["Sato_Ichiro", "Sato_Ichiro"]);
    const tip = await board.attribute(`${ASSIGNEE_CELLS}[title]`, "title");
    assert.equal(tip, "Sato_Ichiro(GitHub)、sato ichiro(GitLab)");
    await board.close();
  });

  it("コマンドの一覧で人ごとに出て、まとめた組に印が付く(FR-007)", async () => {
    const rows = await showAssignees();
    const sato = rows.find((r) => r.label === "Sato_Ichiro");
    assert.ok(sato);
    assert.equal(sato.description, "自動でまとめた組");
    assert.equal(sato.detail, "Sato_Ichiro(GitHub)、sato ichiro(GitLab)");
    const taro = rows.find((r) => r.label === "山田 太郎");
    assert.equal(taro?.description, "");
  });

  it("$( を含む名前はアイコンにならず、文字のまま出る(FR-009、SC-007)", async () => {
    const rows = await showAssignees();
    const ghost = rows.find((r) => r.label.includes("Ghost"));
    assert.ok(ghost?.label.includes("$(rocket)"));
  });

  it("偽の API への通信が0回(FR-008)", () => {
    assert.equal(api.requests.length, 0);
  });
});
