import assert from "node:assert/strict";
import { ModalDialog, VSBrowser } from "vscode-extension-tester";
import { enterBoard, selectRow } from "../support/ui";

describe("open-original-task/open-a-task-in-its-service", () => {
  it("題名を選ぶと、元のサービスの課題のページを開く確認が出る(FR-009)", async () => {
    await selectRow("案件K");
    const board = await enterBoard("案件K");
    await board.click("td.title button");
    await board.close();

    // ブラウザは起動しない。VS Code が外部のページを開く前に出す確認の中に、課題の URL がある
    const dialog = new ModalDialog();
    await VSBrowser.instance.driver.wait(
      async () => await dialog.isDisplayed().catch(() => false),
      20000,
      "ページを開く確認が出ませんでした",
    );
    const text = `${await dialog.getMessage()}\n${await dialog.getDetails()}`;
    assert.ok(text.includes("https://127.0.0.1:18081/org/k-repo/issues/1"));
    await dialog.pushButton("Cancel");
  });
});
