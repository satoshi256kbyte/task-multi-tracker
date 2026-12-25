import assert from "node:assert/strict";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { openFolderWithSettings } from "../support/folder";
import {
  closeAllEditors,
  enterSettings,
  openSettingsScreen,
  readUserSettings,
} from "../support/settings-ui";

const FOLDER_PROJECT = "切り替えのフォルダー案件";

// 保存先を切り替えると、その保存先の中身になる(FR-009、FR-026。シナリオ edit-settings/switch-the-save-target)。
// フォルダーを開き直すので、run.mjs の folders の回で動かす
describe("edit-settings/switch-the-save-target", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  const projectNames = (screen: { texts(s: string): Promise<string[]> }) =>
    screen.texts("tr.project");
  const nameValues = async (screen: Awaited<ReturnType<typeof enterSettings>>) =>
    (await screen.texts("tr.project")).length;

  it("切り替えるとその保存先の中身になり、変更があれば聞く。もう一方は変わらない", async () => {
    await openFolderWithSettings({
      "taskMultiTracker.projects": [
        {
          name: FOLDER_PROJECT,
          sources: [`http://127.0.0.1:${String(FAKE_API_PORTS.github)}/org/sw`],
        },
      ],
    });
    const userBefore = JSON.stringify(await readUserSettings());

    await closeAllEditors();
    await openSettingsScreen();
    const screen = await enterSettings();
    // フォルダーの設定に案件があるので、最初は「このフォルダー」
    assert.equal(await screen.attribute("#target", "value"), "workspace");
    assert.equal(await nameValues(screen), 1);

    // 変更がなければ、そのまま切り替わる
    await screen.press("#target", "ユーザーの設定");
    await screen.waitUntil(
      async () => (await screen.attribute("#target", "value")) === "global",
      "ユーザーの設定に切り替わりませんでした",
    );
    await screen.waitUntil(
      async () => !(await projectNames(screen)).join("").includes(FOLDER_PROJECT),
      "ユーザーの設定の中身になりませんでした",
    );

    // 変更があるときは、捨ててよいかを聞く。「戻す」で切り替えない
    await screen.click("#add-project");
    await screen.press("#target", "このフォルダー");
    assert.match((await screen.texts("#banner")).join(""), /保存していない変更があります/);
    await screen.click("#banner button.keep");
    assert.equal(await screen.attribute("#target", "value"), "global");

    // 「捨てる」で、フォルダーの設定の中身になり、ユーザーの設定との関係が1行出る
    await screen.press("#target", "このフォルダー");
    await screen.click("#banner button.discard");
    await screen.waitUntil(
      async () => (await screen.attribute("#target", "value")) === "workspace",
      "このフォルダーに切り替わりませんでした",
    );
    assert.equal((await screen.texts("#other-note")).join("") !== "", true);
    await screen.close();

    assert.equal(JSON.stringify(await readUserSettings()), userBefore);
    assert.equal(api.requests.length, 0);
  });
});
