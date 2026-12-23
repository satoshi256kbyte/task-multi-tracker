import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import process from "node:process";
import { VSBrowser } from "vscode-extension-tester";
import { enterBoard, selectRow } from "../support/ui";

describe("open-original-task/open-a-task-in-its-service", () => {
  it("題名を選ぶと、元のサービスの課題のページを開く(FR-009)", async () => {
    // VS Code は 127.0.0.1 の URL を確認なしで開く。run.mjs が入れた偽のブラウザが、開いた URL を書く
    const opened = process.env["TMT_OPENED_URLS"];
    if (opened === undefined) throw new Error("TMT_OPENED_URLS がありません");
    await rm(opened, { force: true });
    const read = async (): Promise<string> => await readFile(opened, "utf8").catch(() => "");

    await selectRow("案件K");
    const board = await enterBoard("案件K");
    await board.click("td.title button");
    await board.close();

    await VSBrowser.instance.driver.wait(
      async () => (await read()).includes("https://127.0.0.1:18081/org/k-repo/issues/1"),
      20000,
      "課題のページが開かれませんでした",
    );
    assert.deepEqual((await read()).trim().split("\n"), [
      "https://127.0.0.1:18081/org/k-repo/issues/1",
    ]);
  });
});
