// 設定の画面の操作の共通部分。画面(Webview)を開いて中に入り、使い終わったら外へ戻る。
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { By, EditorView, Key, VSBrowser, WebView, Workbench, until } from "vscode-extension-tester";

const TIMEOUT = 20000;
export const SETTINGS_TITLE = "Task Multi Tracker: 設定";
const USER_SETTINGS = path.resolve("test-resources", "settings", "User", "settings.json");

export async function backToWorkbench(): Promise<void> {
  await VSBrowser.instance.driver.switchTo().defaultContent();
}

/** コマンドパレットから設定の画面を開く。まれに入力欄が出ないので3回まで試し直す */
export async function openSettingsScreen(): Promise<void> {
  await backToWorkbench();
  for (let attempt = 1; ; attempt++) {
    try {
      await new Workbench().executeCommand("Task Multi Tracker: 設定を開く");
      return;
    } catch (error) {
      if (attempt >= 3) throw error;
      await VSBrowser.instance.driver.actions().sendKeys(Key.ESCAPE).perform();
    }
  }
}

/** 前のテストの設定の画面と、閉じたときの知らせを消して、保存済みの中身から始める */
export async function closeSettingsScreen(): Promise<void> {
  if ((await openTitles()).includes(SETTINGS_TITLE)) {
    await new EditorView().closeEditor(SETTINGS_TITLE);
  }
  for (const notification of await new Workbench().getNotifications()) {
    await notification.dismiss();
  }
}

export async function openTitles(): Promise<string[]> {
  await backToWorkbench();
  return new EditorView().getOpenEditorTitles();
}

export interface SettingsScreen {
  has(selector: string): Promise<boolean>;
  texts(selector: string): Promise<string[]>;
  type(selector: string, text: string, index?: number): Promise<void>;
  click(selector: string, index?: number): Promise<void>;
  /** 要素にキーを送る(キーボードだけの操作) */
  press(selector: string, key: string, index?: number): Promise<void>;
  attribute(selector: string, name: string, index?: number): Promise<string | null>;
  /** 条件が満たされるまで待つ */
  waitUntil(condition: () => Promise<boolean>, message: string): Promise<void>;
  close(): Promise<void>;
}

/** 開いた設定の画面の中に入る */
export async function enterSettings(): Promise<SettingsScreen> {
  await backToWorkbench();
  const driver = VSBrowser.instance.driver;
  await driver.wait(async () => (await openTitles()).includes(SETTINGS_TITLE), TIMEOUT);
  await new EditorView().openEditor(SETTINGS_TITLE);
  const webview = new WebView();
  await webview.switchToFrame(TIMEOUT);
  await driver.wait(until.elementLocated(By.css("#save")), TIMEOUT);
  const nth = async (selector: string, index: number) => {
    const target = (await driver.findElements(By.css(selector)))[index];
    if (target === undefined) throw new Error(`見つかりません: ${selector}`);
    return target;
  };
  return {
    async has(selector) {
      return (await driver.findElements(By.css(selector))).length > 0;
    },
    texts: (selector) =>
      driver.executeScript<string[]>(
        "return Array.from(document.querySelectorAll(arguments[0]), (e) => e.innerText.trim());",
        selector,
      ),
    async type(selector, text, index = 0) {
      const input = await nth(selector, index);
      await input.clear();
      await input.sendKeys(text);
    },
    async click(selector, index = 0) {
      await (await nth(selector, index)).click();
    },
    async press(selector, key, index = 0) {
      await (await nth(selector, index)).sendKeys(key);
    },
    async attribute(selector, name, index = 0) {
      return (await nth(selector, index)).getAttribute(name);
    },
    waitUntil: (condition, message) =>
      driver.wait(condition, TIMEOUT, message).then(() => undefined),
    close: () => webview.switchBack(),
  };
}

/** ユーザーの設定のファイルを読む(保存で書かれた中身を確かめる) */
export async function readUserSettings(): Promise<Record<string, unknown>> {
  return JSON.parse(await readFile(USER_SETTINGS, "utf8")) as Record<string, unknown>;
}

/** ユーザーの設定のファイルを外から書き換える(画面を通さない変更を作る) */
export async function writeUserSettings(values: Record<string, unknown>): Promise<void> {
  const current = await readUserSettings();
  await writeFile(USER_SETTINGS, JSON.stringify({ ...current, ...values }, null, 2));
}
