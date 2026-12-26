import assert from "node:assert/strict";
import { Key } from "vscode-extension-tester";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import {
  SETTINGS_TITLE,
  backToWorkbench,
  enterSettings,
  openSettingsScreen,
  openTitles,
  readUserSettings,
} from "../support/settings-ui";

// 設定の画面を開く(FR-001、FR-002、FR-016、FR-027。シナリオ edit-settings/open-the-settings-screen)
describe("edit-settings/open-the-settings-screen", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("2回開いても1つだけで、開いただけでは設定も通信も変わらない。キーボードでタブを切り替えられる", async () => {
    const before = JSON.stringify(await readUserSettings());
    await openSettingsScreen();
    await openSettingsScreen();
    const titles = (await openTitles()).filter((title) => title === SETTINGS_TITLE);
    assert.equal(titles.length, 1);

    const screen = await enterSettings();
    assert.equal((await screen.texts("button[role=tab]")).length, 3);
    // キーボードだけで、2つ目のタブを選ぶ(フォーカスしてから Enter)
    const second = (await screen.attribute("button[role=tab]", "aria-selected", 1)) ?? "";
    assert.equal(second, "false");
    await screen.press("button[role=tab]", Key.ENTER, 1);
    assert.equal(await screen.attribute("button[role=tab]", "aria-selected", 1), "true");
    await screen.close();

    await backToWorkbench();
    assert.equal(JSON.stringify(await readUserSettings()), before);
    assert.equal(api.requests.length, 0);
  });

  it("フォルダーを開いていないとき、「このフォルダー」は選べず、理由が出る(FR-008)", async () => {
    await openSettingsScreen();
    const screen = await enterSettings();
    assert.equal(await screen.attribute("#target option[value=workspace]", "disabled"), "true");
    assert.equal((await screen.texts("#target-note")).join(""), "フォルダーを開いていません");
    await screen.close();
  });
});
