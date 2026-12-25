import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { openFolderWithSettings } from "../support/folder";
import { enterSettings, openSettingsScreen, readUserSettings } from "../support/settings-ui";

const URL_A = `http://127.0.0.1:${String(FAKE_API_PORTS.github)}/org/ws-new`;

// 信頼したフォルダーで「このフォルダー」に保存する(FR-007、FR-008。シナリオ edit-settings/save-settings-to-the-folder)。
// フォルダーを開き直すので、run.mjs の folders の回で動かす。
// 保存したあとの最初の更新の確認は refresh-project-tasks/confirm-a-new-token-destination で確かめる。
// 信頼していないフォルダーは、untrusted の回の refuse-folder-save-when-untrusted で確かめる
describe("edit-settings/save-settings-to-the-folder", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("「このフォルダー」に保存すると、フォルダーの設定に書かれ、ユーザーの設定は変わらない", async () => {
    const folder = await openFolderWithSettings({});
    const userBefore = JSON.stringify(await readUserSettings());

    await openSettingsScreen();
    const screen = await enterSettings();
    assert.equal(await screen.attribute("#target option[value=workspace]", "disabled"), null);
    await screen.press("#target", "このフォルダー");
    await screen.click("#add-project");
    await screen.type("tr.project input.name", "フォルダーの案件");
    await screen.type("tr.project input.url", URL_A);
    await screen.click("#save");
    await screen.waitUntil(
      async () => (await screen.texts("#banner")).join("") === "保存しました",
      "保存の結果が出ませんでした",
    );
    await screen.close();

    const written = JSON.parse(
      await readFile(path.join(folder, ".vscode", "settings.json"), "utf8"),
    ) as Record<string, unknown>;
    assert.deepEqual(written["taskMultiTracker.projects"], [
      { name: "フォルダーの案件", sources: [URL_A] },
    ]);
    assert.equal(JSON.stringify(await readUserSettings()), userBefore);
    // 保存しても、足した案件を取りに行かない。
    // 同じ回の前のテスト(送り先の確かめ)のコメントの読み取りが遅れて届くことがあるので、足した取得元への要求だけを数える
    const toNew = api.requests.filter((r) => r.url.includes("/org/ws-new"));
    assert.deepEqual(
      toNew.map((r) => r.url),
      [],
    );
  });
});
