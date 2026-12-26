import assert from "node:assert/strict";
import { EditorView, VSBrowser } from "vscode-extension-tester";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import {
  SETTINGS_TITLE,
  backToWorkbench,
  enterSettings,
  openSettingsScreen,
} from "../support/settings-ui";

// run.mjs が TMT_GITHUB_TOKEN に値を、TMT_EMPTY_TOKEN に空文字を入れ、TMT_UNSET_TOKEN は設定しない。
// トークンの値は画面にもメッセージにも出ない(FR-004、FR-013、FR-014)
describe("edit-settings/assign-a-token-in-settings", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("値のある変数は「ある」、ない変数と空の変数は「ない」。編集中の名前は「保存すると分かります」", async () => {
    await openSettingsScreen();
    const screen = await enterSettings();
    await screen.click("[role=tab]", 1);
    const names = ["TMT_GITHUB_TOKEN", "TMT_UNSET_TOKEN", "TMT_EMPTY_TOKEN"];
    for (const [index, name] of names.entries()) {
      await screen.click("button.add-credential");
      await screen.type(
        "tr.credential input.url-prefix",
        `https://example${String(index)}.test/`,
        index,
      );
      await screen.type("tr.credential input.token-env", name, index);
    }
    assert.deepEqual(await screen.texts("tr.credential .presence"), [
      "保存すると分かります",
      "保存すると分かります",
      "保存すると分かります",
    ]);
    assert.equal(await screen.has("table#credentials input[type=password]"), false);
    assert.equal((await screen.texts("table#credentials input")).length, 6);
    await screen.close();
  });

  it("保存して開き直すと、ある・ないが出る。値は画面の文字に出ない", async () => {
    let screen = await enterSettings();
    // サービスの選択は select なので、キー入力で選ぶ
    for (let index = 0; index < 3; index++) {
      await screen.press("tr.credential select.service", "GitHub", index);
    }
    await screen.click("#save");
    await screen.waitUntil(
      async () => (await screen.texts("#banner")).join("") === "保存しました",
      "保存の結果が出ませんでした",
    );
    await screen.close();
    await backToWorkbench();
    await new EditorView().closeEditor(SETTINGS_TITLE);
    await openSettingsScreen();
    screen = await enterSettings();
    await screen.click("[role=tab]", 1);
    assert.deepEqual(await screen.texts("tr.credential .presence"), ["ある", "ない", "ない"]);
    const driver = VSBrowser.instance.driver;
    const page = await driver.executeScript<string>("return document.body.innerText;");
    assert.equal(page.includes("e2e-github-token"), false);
    await screen.close();
    assert.equal(api.requests.length, 0);
  });
});
