import assert from "node:assert/strict";
import { By, VSBrowser } from "vscode-extension-tester";
import { githubIssue, startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { openFolderWithSettings } from "../support/folder";
import { enterBoard, selectRow } from "../support/ui";

const PROJECT = "確かめの案件";
const ISSUES = "/api/v3/repos/org/ws-repo/issues";

// ワークスペースの設定だけが決めた新しい組(環境変数 TMT_GITHUB_TOKEN_ACME を 127.0.0.1:18081 へ)は、送る前に確かめる(FR-012〜FR-014)
describe("refresh-project-tasks/confirm-a-new-token-destination", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS), (request) =>
      request.url.startsWith(`${ISSUES}?`)
        ? { status: 200, body: [githubIssue("org/ws-repo", 1, "確かめた課題")] }
        : undefined,
    );
  });
  after(async () => {
    await api.close();
  });

  const issueRequests = () => api.requests.filter((r) => r.url.startsWith(`${ISSUES}?`));

  async function pressRefresh(): Promise<void> {
    await selectRow(PROJECT);
    const board = await enterBoard(PROJECT);
    await board.click("button.refresh");
    await board.close();
  }

  // 確かめのダイアログ(window.dialogStyle は custom)を、画面の外の文書から探して答える
  async function answer(button: string): Promise<string> {
    const driver = VSBrowser.instance.driver;
    await driver.switchTo().defaultContent();
    let last = "";
    const message: string = await driver
      .wait<string>(
        async () => {
          try {
            const text = await driver.executeScript<string>(
              "const e = document.querySelector('.monaco-dialog-box .dialog-message-text');" +
                " return e === null ? '' : e.textContent;",
            );
            if (text !== "") return text;
            last = await driver.executeScript<string>(
              "const d = document.querySelector('.monaco-dialog-box');" +
                " return (d === null ? 'no dialog box' : d.outerHTML.slice(0, 2000)) +" +
                " ' frames=' + document.querySelectorAll('iframe').length + ' url=' + location.href;",
            );
            return false;
          } catch (error) {
            last = String(error);
            return false;
          }
        },
        20000,
        "確かめのダイアログが出ませんでした",
      )
      .catch((error: unknown) => {
        throw new Error(`${String(error)} ${last}`);
      });
    const buttons = await driver.findElements(
      By.css(".monaco-dialog-box .dialog-buttons-row .monaco-button"),
    );
    for (const candidate of buttons) {
      const label = await driver.executeScript<string>(
        "return arguments[0].textContent;",
        candidate,
      );
      if (label.trim() === button) {
        await candidate.click();
        return message;
      }
    }
    throw new Error(`ボタンが見つかりません: ${button}`);
  }

  it("「送らない」では通信せず、「送る」で取り、次の更新では聞かない", async () => {
    await openFolderWithSettings({
      "taskMultiTracker.projects": [
        { name: PROJECT, sources: ["http://127.0.0.1:18081/org/ws-repo"] },
      ],
      "taskMultiTracker.credentials": [
        {
          urlPrefix: "http://127.0.0.1:18081/org/ws-repo/",
          service: "github",
          tokenEnv: "TMT_GITHUB_TOKEN_ACME",
        },
      ],
    });

    await pressRefresh();
    const message = await answer("送らない");
    assert.equal(
      message,
      "このフォルダーの設定は、環境変数 TMT_GITHUB_TOKEN_ACME のトークンを 127.0.0.1:18081 に送ります。送りますか",
    );
    assert.ok(!message.includes("e2e-github-token"));
    assert.equal(issueRequests().length, 0);

    // 「送らない」は覚えない。次の更新でまた聞く
    await pressRefresh();
    await answer("送る");
    const board = await enterBoard(PROJECT);
    await board.waitUntil(async () => (await board.titles()).length > 0, "課題が出ませんでした");
    await board.close();
    assert.equal(issueRequests()[0]?.headers["authorization"], "Bearer e2e-github-token-acme");

    // 「送る」は覚える。次の更新ではダイアログが出ず、そのまま取る
    const before = issueRequests().length;
    await pressRefresh();
    await VSBrowser.instance.driver.wait(
      () => issueRequests().length > before,
      20000,
      "ダイアログなしで取りに行きませんでした",
    );
  });
});
