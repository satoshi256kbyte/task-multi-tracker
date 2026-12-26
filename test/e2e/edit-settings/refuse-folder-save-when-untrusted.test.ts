import assert from "node:assert/strict";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { openFolderWithSettings, WORKSPACE_PROJECT, WORKSPACE_SETTINGS } from "../support/folder";
import { enterSettings, openSettingsScreen } from "../support/settings-ui";

// 信頼していないフォルダーでは「このフォルダー」を選べず、フォルダーの設定は読まれない(FR-008、FR-024)。
// 制限モードで起動する run.mjs の untrusted の回で動かす
describe("edit-settings/save-settings-to-the-folder (untrusted)", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("「このフォルダー」は選べず、理由が出る。フォルダーの案件は画面に出ない", async () => {
    await openFolderWithSettings(WORKSPACE_SETTINGS);
    await openSettingsScreen();
    const screen = await enterSettings();
    assert.equal(await screen.attribute("#target option[value=workspace]", "disabled"), "true");
    assert.equal((await screen.texts("#target-note")).join(""), "信頼していないフォルダーです");
    const names = await screen.texts("tr.project");
    assert.ok(!names.join("").includes(WORKSPACE_PROJECT));
    await screen.close();
    assert.equal(api.requests.length, 0);
  });
});
