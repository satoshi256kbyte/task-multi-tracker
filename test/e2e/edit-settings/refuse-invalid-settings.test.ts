import assert from "node:assert/strict";
import { VSBrowser } from "vscode-extension-tester";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import {
  enterSettings,
  openSettingsScreen,
  readUserSettings,
  closeSettingsScreen,
} from "../support/settings-ui";

// 設定の回にはトークンの割り当てがないので、サービスがホストで決まる URL にする(保存では通信しない)
const GOOD_URL = "https://github.com/org/front";

// 間違った設定は保存しない(FR-011、FR-012、FR-022、FR-023、FR-025)。
// 割り当てと対応表の表は、それぞれ US3、US5 の画面で足す。ここでは案件の表の間違いを確かめる
describe("edit-settings/refuse-invalid-settings", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("形の違う URL、重なる名前、重なるキーでは何も書かれず、横に理由が出る。直すと保存できる", async () => {
    const before = await readUserSettings();
    await closeSettingsScreen();
    await openSettingsScreen();
    const screen = await enterSettings();
    await screen.click("[role=tab]", 0);
    const first = (await screen.texts("tr.project")).length;
    // URL の入力欄は、前の案件の取得元の数だけ先にある。案件の行とは数え方が違う
    const firstUrl = (await screen.texts("tr.project input.url")).length;
    await screen.click("#add-project");
    await screen.click("#add-project");
    await screen.type("tr.project input.name", "重なる案件", first);
    await screen.type("tr.project input.name", "重なる案件", first + 1);
    await screen.type("tr.project input.key", "DUP", first);
    await screen.type("tr.project input.key", "DUP", first + 1);
    await screen.type("tr.project input.url", "これはURLではありません", firstUrl);
    await screen.type("tr.project input.url", GOOD_URL, firstUrl + 1);

    await screen.click("#save");
    await screen.waitUntil(
      async () => (await screen.texts("span.issue")).length > 0,
      "理由が出ませんでした",
    );
    const reasons = (await screen.texts("span.issue")).join("\n");
    assert.match(reasons, /URL の形が正しくありません/);
    assert.match(reasons, /名前が重なっています/);
    assert.match(reasons, /キーが重なっています/);
    assert.deepEqual(await readUserSettings(), before);
    // 入れた内容が残っている
    const driver = VSBrowser.instance.driver;
    const names = await driver.executeScript<string[]>(
      "return Array.from(document.querySelectorAll('tr.project input.name'), (e) => e.value);",
    );
    assert.equal(names.filter((n) => n === "重なる案件").length, 2);

    // 直すと保存できる
    await screen.type("tr.project input.name", "直した案件", first + 1);
    await screen.type("tr.project input.key", "FIXED", first + 1);
    await screen.type("tr.project input.url", GOOD_URL, firstUrl);
    await screen.click("#save");
    await screen.waitUntil(
      async () => (await screen.texts("#banner")).join("") === "保存しました",
      "保存の結果が出ませんでした",
    );
    await screen.close();
    const projects = (await readUserSettings())["taskMultiTracker.projects"] as { name: string }[];
    assert.ok(projects.some((p) => p.name === "直した案件"));
    assert.equal(api.requests.length, 0);
  });
});
