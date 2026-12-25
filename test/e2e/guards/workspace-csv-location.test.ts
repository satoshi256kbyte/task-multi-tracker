// ワークスペースの設定の csv の場所の決め(FR-013、US4-4、US4-7)。信頼しているフォルダーを開き直すので、守りの回に入れる。
// ファイル名は、redirect-and-workspace-settings の後に動くように決めている(開き直す前に、ユーザーの案件を使う確認を済ませるため)。
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { openFolderWithSettings } from "../support/folder";
import { enterBoard, projectLabels, selectRow } from "../support/ui";

const HEAD = "キー,件名,詳細,状態ID,状態,担当者,開始日,期限日,更新日\n";
const URL = (key: string): string =>
  `http://127.0.0.1:${String(FAKE_API_PORTS.backlog)}/projects/${key}`;

describe("guards/workspace-csv-location", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("相対パスはワークスペースのフォルダーからの場所として読め、フォルダーの外に出るものは案件が出ない(US4-4、US4-7)", async () => {
    const folder = await openFolderWithSettings({
      "taskMultiTracker.projects": [
        { name: "WS相対", sources: [{ url: URL("WSREL"), csv: "data/demo.csv" }] },
        { name: "WS外", sources: [{ url: URL("WSOUT"), csv: "../outside.csv" }] },
      ],
    });
    await mkdir(path.join(folder, "data"));
    await writeFile(
      path.join(folder, "data", "demo.csv"),
      `${HEAD}WSREL-1,フォルダー内の課題,,1,未対応,,,,2026/01/10 09:30\n`,
    );

    const labels = await projectLabels();
    assert.ok(labels.includes("WS相対"));
    assert.ok(!labels.includes("WS外"));

    await selectRow("WS相対");
    const board = await enterBoard("WS相対");
    await board.click("button.refresh");
    await board.waitUntil(
      async () => (await board.titles()).includes("フォルダー内の課題"),
      "CSV の課題が画面に出ませんでした",
    );
    assert.equal(api.requests.length, 0);
    assert.ok(!(await board.text("body")).includes(folder));
    await board.close();
  });
});
