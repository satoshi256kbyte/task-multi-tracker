import assert from "node:assert/strict";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { readCache } from "../support/fixture";
import { enterBoard, selectRow } from "../support/ui";

// 担当の列は左から6番目(種類の列のあと)
const ASSIGNEE_CELLS = "tbody tr td:nth-child(6)";

describe("match-assignees/match-by-member-table", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("3サービスの担当が対応表の名前で出て、2案件で同じ名前になる(FR-001〜FR-003)", async () => {
    await selectRow("案件A");
    const boardA = await enterBoard("案件A");
    // 並び: GitHub front、GitLab、Backlog、GitHub api(鈴木 花子は上のメンバー)、GitHub front 完了(担当なし)
    assert.deepEqual((await boardA.text(ASSIGNEE_CELLS)).split("\n"), [
      "山田 太郎",
      "山田 太郎",
      "山田 太郎",
      "鈴木 花子",
      "",
    ]);
    await boardA.close();

    await selectRow("案件K");
    const boardK = await enterBoard("案件K");
    // 案件K は課題と PR の2行。PR の担当も同じように名寄せする
    assert.deepEqual((await boardK.text(ASSIGNEE_CELLS)).split("\n"), ["山田 太郎", "山田 太郎"]);
    await boardK.close();
  });

  it("偽の API への通信が0回で、保存した控えの担当は元の表記のまま(FR-008)", async () => {
    assert.equal(api.requests.length, 0);
    const cache = await readCache();
    const front = cache.sources["github:127.0.0.1:18081/org/front"]?.tasks[0];
    assert.equal(front?.assignee, "taro-yamada");
  });
});
