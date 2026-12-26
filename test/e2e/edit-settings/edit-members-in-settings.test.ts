import assert from "node:assert/strict";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterSettings, openSettingsScreen, readUserSettings } from "../support/settings-ui";

// 対応表を直して保存する(FR-005、FR-023。シナリオ edit-settings/edit-members-in-settings)
describe("edit-settings/edit-members-in-settings", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("対応表に1人足して保存すると書かれる。名前が重なると何も書かれず、横に理由が出る", async () => {
    await openSettingsScreen();
    const screen = await enterSettings();
    await screen.click("[role=tab]", 2);
    await screen.click("#add-member");
    await screen.type("tr.member input.name", "山田 太郎", 0);
    await screen.type("tr.member input.account", "yamada", 0);
    await screen.click("#save");
    await screen.waitUntil(
      async () => (await screen.texts("#banner")).join("") === "保存しました",
      "保存の結果が出ませんでした",
    );
    const saved = (await readUserSettings())["taskMultiTracker.members"] as {
      name: string;
      accounts: string[];
    }[];
    assert.deepEqual(saved, [{ name: "山田 太郎", accounts: ["yamada"] }]);

    // 名前が重なると、何も書かれず、その名前の横に理由が出る
    const before = await readUserSettings();
    await screen.click("#add-member");
    await screen.type("tr.member input.name", "山田 太郎", 1);
    await screen.type("tr.member input.account", "yamada2", 1);
    await screen.click("#save");
    await screen.waitUntil(
      async () => (await screen.texts("span.issue")).length > 0,
      "理由が出ませんでした",
    );
    assert.match((await screen.texts("span.issue")).join("\n"), /名前が重なっています/);
    assert.deepEqual(await readUserSettings(), before);
    await screen.close();
    assert.equal(api.requests.length, 0);
  });
});
