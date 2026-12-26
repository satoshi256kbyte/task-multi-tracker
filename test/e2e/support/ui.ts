// 画面の操作の共通部分。案件の一覧を押して、課題の画面(Webview)の中を読む。
import {
  ActivityBar,
  By,
  EditorView,
  InputBox,
  Key,
  VSBrowser,
  WebView,
  Workbench,
  until,
} from "vscode-extension-tester";
import type { ViewSection } from "vscode-extension-tester";
import { seedCache } from "./fixture";

const TIMEOUT = 20000;

/**
 * 課題の画面(Webview)の中に入ったまま前のテストが落ちても、次のテストが VS Code の画面を見失わないよう、
 * 外の画面に戻してから操作する
 */
async function backToWorkbench(): Promise<void> {
  await VSBrowser.instance.driver.switchTo().defaultContent();
}

/** 拡張機能を起動する前に控えを用意してから、案件の一覧を開く */
export async function openTree(): Promise<ViewSection> {
  await backToWorkbench();
  await seedCache();
  const driver = VSBrowser.instance.driver;
  // VS Code が別のフォルダを開き直した直後は、サイドバーがまだ操作できないことがある。操作できるまで試し直す
  let section: ViewSection | undefined;
  await driver.wait(
    async () => {
      try {
        const control = await new ActivityBar().getViewControl("Task Multi Tracker");
        if (control === undefined) return false;
        const view = await control.openView();
        const found = await view.getContent().getSection("案件");
        if ((await found.getVisibleItems()).length === 0) return false;
        section = found;
        return true;
      } catch {
        return false;
      }
    },
    60000,
    "案件の一覧が開けませんでした",
  );
  if (section === undefined) throw new Error("案件の一覧が開けませんでした");
  return section;
}

export async function projectLabels(): Promise<string[]> {
  const section = await openTree();
  const items = await section.getVisibleItems();
  return Promise.all(items.map((item) => item.getText()));
}

/** 例: selectRow("案件A")、selectRow("案件A", "GitHub")、selectRow("案件A", "GitHub", "org/front(127.0.0.1:18081)") */
export async function selectRow(...path: string[]): Promise<void> {
  // 前のテストの課題の画面が残ると、タブがあふれて、目当てのタブが見えなくなる。開く前に全部閉じる
  await backToWorkbench();
  await new EditorView().closeAllEditors();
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
  // 案件が多いと、展開した案件の行で目当ての行が画面の外に出る。展開した行を閉じて、探し直す
  if (parents.length === 0) {
    // 1つ閉じると行が描き直され、前に取った行は古くなる。閉じるたびに行を取り直す
    for (let round = 0; round < 50; round += 1) {
      let collapsed = false;
      try {
        for (const item of await section.getVisibleItems()) {
          const folder = item as unknown as {
            isExpanded(): Promise<boolean>;
            collapse(): Promise<void>;
          };
          if (await folder.isExpanded()) {
            await folder.collapse();
            collapsed = true;
            break;
          }
        }
      } catch {
        collapsed = true;
      }
      if (!collapsed) break;
    }
    for (const item of await section.getVisibleItems()) {
      if ((await item.getText()) === wanted) {
        await item.select();
        return;
      }
    }
  }
  throw new Error(`行が見つかりません: ${path.join(" > ")}`);
}

export interface Board {
  titles(): Promise<string[]>;
  text(selector: string): Promise<string>;
  has(selector: string): Promise<boolean>;
  /** 一致した要素の文字を1つずつ(行ごとに読みたいとき) */
  texts(selector: string): Promise<string[]>;
  /** `select` を選び直して、`change` を起こす */
  select(selector: string, value: string): Promise<void>;
  /** 一致した要素の属性。なければ null */
  attribute(selector: string, name: string, index?: number): Promise<string | null>;
  /** 画面の中のボタンやチェックボックスを押す */
  click(selector: string, index?: number): Promise<void>;
  /** 条件が満たされるまで待つ(更新の終わりを待つ)。満たされなければ失敗にする */
  waitUntil(condition: () => Promise<boolean>, message: string): Promise<void>;
  close(): Promise<void>;
}

export interface EnterOptions {
  /**
   * 開いた直後の見せ方はガントチャート(docs/機能-見せ方の切り替え.md)。
   * 一覧の表を読む E2E のため、既定では一覧を選んでから返す。開いた直後の見せ方を確かめるときは "initial"
   */
  view?: "list" | "initial";
}

/** 開いた課題の画面の中に入る。使い終わったら close で外へ戻る */
export async function enterBoard(projectName: string, options: EnterOptions = {}): Promise<Board> {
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
  if ((options.view ?? "list") === "list") {
    await driver.executeScript("document.querySelector('button.view-list')?.click();");
  }

  // 一度のスクリプトでまとめて読む。要素ごとに getText を呼ぶと、案件N(約1900行)で数十秒かかる。
  // 1回で読むので、描き直しの途中で要素が消える(StaleElementReferenceError)こともない
  const texts = async (selector: string): Promise<string[]> =>
    driver.executeScript<string[]>(
      "return Array.from(document.querySelectorAll(arguments[0]), (e) => e.innerText.trim());",
      selector,
    );

  return {
    titles: () => texts("tbody tr .task-link"),
    texts,
    async select(selector, value) {
      await driver.executeScript(
        "const e = document.querySelector(arguments[0]); e.value = arguments[1]; e.dispatchEvent(new Event('change'));",
        selector,
        value,
      );
    },
    async text(selector) {
      return (await texts(selector)).join("\n");
    },
    async has(selector) {
      return (await driver.findElements(By.css(selector))).length > 0;
    },
    async attribute(selector, name, index = 0) {
      const found = await driver.findElements(By.css(selector));
      const target = found[index];
      if (target === undefined) throw new Error(`見つかりません: ${selector}`);
      return target.getAttribute(name);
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
  // コマンドパレットの入力欄が、まれに5秒以内に出ないことがある。3回まで試し直す
  for (let attempt = 1; ; attempt++) {
    try {
      await new Workbench().executeCommand("Task Multi Tracker: 全部取り直す");
      break;
    } catch (error) {
      if (attempt >= 3) throw error;
      await VSBrowser.instance.driver.actions().sendKeys(Key.ESCAPE).perform();
    }
  }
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

/** コマンドパレットから、担当者の名寄せを見るを選び、QuickPick の行(ラベルと説明と詳細)を読んで閉じる */
export async function showAssignees(): Promise<
  { label: string; description: string; detail: string }[]
> {
  await backToWorkbench();
  const workbench = new Workbench();
  await workbench.executeCommand("Task Multi Tracker: 担当者の名寄せを見る");
  const input = await InputBox.create();
  const picks = await input.getQuickPicks();
  const rows = await Promise.all(
    picks.map(async (pick) => ({
      label: await pick.getLabel(),
      description: (await pick.getDescription()) ?? "",
      detail: (await pick.getDetail()) ?? "",
    })),
  );
  await input.cancel();
  return rows;
}
