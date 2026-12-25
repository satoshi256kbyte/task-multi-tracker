import assert from "node:assert/strict";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import {
  enterSettings,
  openSettingsScreen,
  readUserSettings,
  writeUserSettings,
  closeSettingsScreen,
} from "../support/settings-ui";

// 画面を開いたまま設定を外から変える(FR-020。シナリオ edit-settings/reload-settings-changed-outside)
describe("edit-settings/reload-settings-changed-outside", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("変更がなければ読み直す。あれば選ぶまで入れた内容が消えない。自分の保存では出ない", async () => {
    await closeSettingsScreen();
    await openSettingsScreen();
    const screen = await enterSettings();
    await screen.click("[role=tab]", 2);

    // 変更がなければ、自動で読み直す
    await writeUserSettings({ "taskMultiTracker.members": [{ name: "外A", accounts: ["a"] }] });
    await screen.waitUntil(
      async () =>
        (await screen.has("tr.member input.name")) &&
        (await screen.attribute("tr.member input.name", "value")) === "外A",
      "外での変更が反映されませんでした",
    );
    assert.equal(await screen.attribute("tr.member input.name", "value"), "外A");

    // 変更があるときは、選ぶまで入れた内容を残す
    await screen.click("[role=tab]", 0);
    await screen.click("#add-project");
    await screen.type("tr.project input.name", "入力中の案件");
    await writeUserSettings({ "taskMultiTracker.members": [{ name: "外B", accounts: ["b"] }] });
    await screen.waitUntil(
      async () => (await screen.texts("#banner")).join("").includes("設定が外で変わりました"),
      "外での変更の知らせが出ませんでした",
    );
    assert.equal(await screen.attribute("tr.project input.name", "value"), "入力中の案件");
    await screen.click("#banner button.reload");
    await screen.click("[role=tab]", 2);
    assert.equal(await screen.attribute("tr.member input.name", "value"), "外B");

    // この画面からの保存では出ない
    await screen.type("tr.member input.name", "外C");
    await screen.click("#save");
    await screen.waitUntil(
      async () => (await screen.texts("#banner")).join("") === "保存しました",
      "保存の結果が出ませんでした",
    );
    await new Promise((resolve) => setTimeout(resolve, 1500));
    assert.equal((await screen.texts("#banner")).join(""), "保存しました");
    const saved = (await readUserSettings())["taskMultiTracker.members"] as { name: string }[];
    assert.equal(saved[0]?.name, "外C");
    await screen.close();
    assert.equal(api.requests.length, 0);
  });
});
