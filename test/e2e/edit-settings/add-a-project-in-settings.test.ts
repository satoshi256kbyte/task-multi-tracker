import assert from "node:assert/strict";
import { EditorView, VSBrowser, Workbench } from "vscode-extension-tester";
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
import { projectLabels } from "../support/ui";

// 設定の回のユーザーの設定にはトークンの割り当てがないので、サービスがホストで決まる github.com の URL にする。
// 保存では取りに行かないので、本物の GitHub へは通信しない
const URL_A = "https://github.com/org/front";
const URL_B = "https://github.com/org/api";
// CSV の取得元。保存しても、ファイルは開かない(なくてよい)
const URL_C = "https://example.backlog.com/projects/CSVQ";
const CSV_C = "~/tmt-e2e-none/issues.csv";

// 設定が空の状態から案件を足して保存する(FR-001〜FR-003、FR-006、FR-010、FR-017〜FR-019)。
// run.mjs の settings の回で動かす(設定が空のユーザー設定で起動し、保存で設定を書き換えるため別の回)
describe("edit-settings/add-a-project-in-settings", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("案件を足して保存すると、設定に書かれ、案件の一覧に並ぶ。通信しない", async () => {
    await openSettingsScreen();
    const screen = await enterSettings();
    await screen.click("#add-project");
    await screen.type("tr.project input.name", "新しい案件");
    await screen.type("tr.project input.url", URL_A);
    // 取得元を足す、案件を足す、上下の入れ替え、消す
    await screen.click("tr.project button.add-source");
    await screen.type("tr.project input.url", URL_B, 1);
    await screen.type("tr.project input.start-field", "開始", 1);
    await screen.type("tr.project input.due-field", "期限", 1);
    await screen.click("tr.project button.add-source");
    await screen.type("tr.project input.url", URL_C, 2);
    await screen.type("tr.project input.csv", CSV_C, 2);
    await screen.click("#add-project");
    assert.equal(await screen.attribute("tr.project button.up", "disabled", 0), "true");
    assert.equal(await screen.attribute("tr.project button.down", "disabled", 1), "true");
    await screen.click("tr.project button.remove", 1);
    assert.equal((await screen.texts("tr.project")).length, 1);
    assert.match((await screen.texts("#dirty")).join(""), /保存していない変更/);

    await screen.click("#save");
    await screen.waitUntil(
      async () => (await screen.texts("#banner")).join("") === "保存しました",
      "保存の結果が出ませんでした",
    );
    await screen.close();

    const projects = (await readUserSettings())["taskMultiTracker.projects"];
    assert.deepEqual(projects, [
      {
        name: "新しい案件",
        sources: [
          URL_A,
          { url: URL_B, startField: "開始", dueField: "期限" },
          { url: URL_C, csv: CSV_C },
        ],
      },
    ]);
    await backToWorkbench();
    assert.ok((await projectLabels()).includes("新しい案件"));
    assert.equal(api.requests.length, 0);
  });

  it("保存せず閉じると、閉じたあとに知らせが出て、「開き直す」で入れた内容に戻る", async () => {
    await openSettingsScreen();
    const screen = await enterSettings();
    await screen.click("#add-project");
    await screen.type("tr.project input.name", "保存しない案件", 1);
    await screen.close();
    await backToWorkbench();
    await new EditorView().closeEditor(SETTINGS_TITLE);

    const driver = VSBrowser.instance.driver;
    const message = "保存していない設定の変更がありました";
    // 知らせは、エディターを閉じたあとに非同期で出る。出るまで待つ
    await driver.wait(
      async () => {
        try {
          for (const notification of await new Workbench().getNotifications()) {
            if ((await notification.getMessage()).includes(message)) {
              await notification.takeAction("開き直す");
              return true;
            }
          }
        } catch {
          // 知らせの一覧が組み替わる間は、要素が古くなる。次の確認で取り直す
        }
        return false;
      },
      20000,
      "閉じたあとの知らせが出ませんでした",
    );
    await driver.wait(async () => (await openTitles()).includes(SETTINGS_TITLE), 20000);
    const again = await enterSettings();
    const values = await driver.executeScript<string[]>(
      "return Array.from(document.querySelectorAll('tr.project input.name'), (e) => e.value);",
    );
    assert.ok(values.includes("保存しない案件"));
    await again.close();

    // 保存しない下書きを、次のテストに残さない。閉じたときの知らせも消す
    await backToWorkbench();
    await new EditorView().closeEditor(SETTINGS_TITLE);
    for (const notification of await new Workbench().getNotifications()) {
      await notification.dismiss();
    }
  });
});
