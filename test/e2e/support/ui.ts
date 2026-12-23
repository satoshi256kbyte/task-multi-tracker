// 画面の操作の共通部分。案件の一覧を押して、課題の画面(Webview)の中を読む。
import {
  ActivityBar,
  By,
  EditorView,
  VSBrowser,
  WebView,
  Workbench,
  until,
} from "vscode-extension-tester";
import type { ViewSection } from "vscode-extension-tester";
import { seedCache } from "./fixture";

const TIMEOUT = 20000;

/** 拡張機能を起動する前に控えを用意してから、案件の一覧を開く */
/**
 * 課題の画面(Webview)の中に入ったまま前のテストが落ちても、次のテストが VS Code の画面を見失わないよう、
 * 外の画面に戻してから操作する
 */
async function backToWorkbench(): Promise<void> {
  await VSBrowser.instance.driver.switchTo().defaultContent();
}

export async function openTree(): Promise<ViewSection> {
  await backToWorkbench();
  await seedCache();
  const control = await new ActivityBar().getViewControl("Task Multi Tracker");
  if (control === undefined) throw new Error("Task Multi Tracker のアイコンがありません");
  const view = await control.openView();
  const section = await view.getContent().getSection("案件");
  await VSBrowser.instance.driver.wait(
    async () => (await section.getVisibleItems()).length > 0,
    TIMEOUT,
  );
  return section;
}

export async function projectLabels(): Promise<string[]> {
  const section = await openTree();
  const items = await section.getVisibleItems();
  return Promise.all(items.map((item) => item.getText()));
}

/** 例: selectRow("案件A")、selectRow("案件A", "GitHub")、selectRow("案件A", "GitHub", "org/front(127.0.0.1:18081)") */
export async function selectRow(...path: string[]): Promise<void> {
  const section = await openTree();
  const parents = path.slice(0, -1);
  const wanted = path.at(-1);
  if (wanted === undefined) throw new Error("行の名前がありません");
  const candidates =
    parents.length === 0 ? await section.getVisibleItems() : await section.openItem(...parents);
  for (const item of candidates) {
    if ((await item.getText()) === wanted) {
      await item.select();
      return;
    }
  }
  throw new Error(`行が見つかりません: ${path.join(" > ")}`);
}

export interface Board {
  titles(): Promise<string[]>;
  text(selector: string): Promise<string>;
  has(selector: string): Promise<boolean>;
  /** 画面の中のボタンやチェックボックスを押す */
  click(selector: string, index?: number): Promise<void>;
  /** 条件が満たされるまで待つ(更新の終わりを待つ)。満たされなければ失敗にする */
  waitUntil(condition: () => Promise<boolean>, message: string): Promise<void>;
  close(): Promise<void>;
}

/** 開いた課題の画面の中に入る。使い終わったら close で外へ戻る */
export async function enterBoard(projectName: string): Promise<Board> {
  await backToWorkbench();
  const driver = VSBrowser.instance.driver;
  await driver.wait(async () => {
    const titles = await new EditorView().getOpenEditorTitles();
    return titles.includes(projectName);
  }, TIMEOUT);
  const editor = new EditorView();
  await editor.openEditor(projectName);
  const webview = new WebView();
  await webview.switchToFrame(TIMEOUT);
  await driver.wait(until.elementLocated(By.css("h1")), TIMEOUT);

  const texts = async (selector: string): Promise<string[]> =>
    Promise.all((await driver.findElements(By.css(selector))).map((e) => e.getText()));

  return {
    titles: () => texts("tbody tr td.title"),
    async text(selector) {
      return (await texts(selector)).join("\n");
    },
    async has(selector) {
      return (await driver.findElements(By.css(selector))).length > 0;
    },
    async click(selector, index = 0) {
      const found = await driver.findElements(By.css(selector));
      const target = found[index];
      if (target === undefined) throw new Error(`見つかりません: ${selector}`);
      await target.click();
    },
    waitUntil: (condition, message) =>
      driver.wait(condition, TIMEOUT, message).then(() => undefined),
    close: () => webview.switchBack(),
  };
}

/** コマンドパレットから、全部取り直すを選ぶ。画面(Webview)の外で呼ぶ */
export async function runRefetchAll(): Promise<void> {
  await backToWorkbench();
  await new Workbench().executeCommand("Task Multi Tracker: 全部取り直す");
  await waitUntilIdle();
}

const BUSY = "//*[contains(@class,'statusbar')]//*[contains(text(),'Task Multi Tracker: 更新中')]";

/**
 * 全部取り直しは全部の案件を取りに行くので、終わる前に次の操作をすると、実行中の2回目として無視される。
 * ステータスバーの「更新中」が出て消えるまで待つ
 */
async function waitUntilIdle(): Promise<void> {
  const driver = VSBrowser.instance.driver;
  const busy = async (): Promise<boolean> => (await driver.findElements(By.xpath(BUSY))).length > 0;
  await driver.wait(busy, 5000).catch(() => undefined);
  await driver.wait(async () => !(await busy()), 120000, "全部取り直しが終わりませんでした");
}

/** 出ている通知の文を全部読む */
export async function notificationTexts(): Promise<string[]> {
  await backToWorkbench();
  // 通知は、読んでいる間に増えたり消えたりする。読めなかった通知は飛ばす
  const notifications = await new Workbench().getNotifications().catch(() => []);
  const texts = await Promise.all(notifications.map((n) => n.getMessage().catch(() => "")));
  return texts.filter((t) => t !== "");
}

/** 条件を満たす通知が出るまで待つ。画面(Webview)の外で呼ぶ */
export async function waitForNotification(includes: string, message: string): Promise<string> {
  let found = "";
  await VSBrowser.instance.driver.wait(
    async () => {
      found = (await notificationTexts()).find((t) => t.includes(includes)) ?? "";
      return found !== "";
    },
    TIMEOUT,
    message,
  );
  return found;
}
