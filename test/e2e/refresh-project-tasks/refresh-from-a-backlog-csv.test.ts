import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";
import { copyFile, mkdir, rm, rmdir, unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  BottomBarPanel,
  Key,
  NotificationType,
  VSBrowser,
  Workbench,
} from "vscode-extension-tester";
import { githubIssue, startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { enterBoard, projectLabels, runRefetchAll, selectRow } from "../support/ui";

const CSV_DIR = path.resolve("test", "fixtures");
const TMP_DIR = path.resolve("test-resources", "csv-tmp");
const HEAD = "キー,件名,詳細,状態ID,状態,担当者,開始日,期限日,更新日\n";
const HOME_DIR = path.join(os.homedir(), ".tmt-e2e-csv");
const HOME_CSV = path.join(HOME_DIR, "home.csv");
const TITLES = ["サンプルの課題1", "サンプルの課題2", "サンプルの課題3", "サンプルの課題4"];

/** 通知の中心にある通知の文 */
async function notificationMessages(): Promise<string[]> {
  const center = await new Workbench().openNotificationsCenter();
  const list = await center.getNotifications(NotificationType.Any);
  const messages = await Promise.all(list.map((item) => item.getMessage()));
  await center.close();
  return messages;
}

/** 出力チャネルの全文。呼び出し数の行を読む */
async function readOutput(): Promise<string> {
  const view = await new BottomBarPanel().openOutputView();
  await view.selectChannel("Task Multi Tracker");
  const text = await view.getText();
  await VSBrowser.instance.driver.actions().sendKeys(Key.ESCAPE).perform();
  return text;
}

/** DEMO-1〜DEMO-n の n 行(ヘッダーを除く)の、作り物の CSV */
function rowsCsv(key: string, count: number): string {
  const rows = Array.from(
    { length: count },
    (_, i) => `${key}-${String(i + 1)},課題${String(i + 1)},,1,未対応,,,,2026/01/10 09:30`,
  );
  return `${HEAD}${rows.join("\n")}\n`;
}

/** ちょうど size バイトにそろえた、作り物の CSV(詳細を埋める) */
function csvOfSize(key: string, size: number): Buffer {
  const head = Buffer.from(`${HEAD}${key}-1,件名,`, "utf8");
  const tail = Buffer.from(",1,未対応,,,,2026/01/10 09:30\n", "utf8");
  return Buffer.concat([head, Buffer.alloc(size - head.length - tail.length, "a"), tail]);
}

describe("refresh-project-tasks/refresh-from-a-backlog-csv", () => {
  let api: FakeApi;
  before(async () => {
    // 偽の API は、どの要求にも 404 を返す。CSV の取得元は、1回も呼ばない
    api = await startFakeApi(Object.values(FAKE_API_PORTS), (request) => {
      // 混在の案件の GitHub の取得元だけが、取れる
      if (request.url.startsWith("/api/v3/repos/org/mix-repo/issues")) {
        return { status: 200, body: [githubIssue("org/mix-repo", 1, "混在 新しい題名")] };
      }
      return undefined;
    });
    // 大きいファイルとパイプは、リポジトリに置かず、テストの中で作る。missing*.csv は作らない
    await mkdir(TMP_DIR, { recursive: true });
    await writeFile(path.join(TMP_DIR, "big.csv"), csvOfSize("BIG", 10 * 1024 * 1024 + 1));
    await writeFile(path.join(TMP_DIR, "rows-10001.csv"), rowsCsv("ROWS", 10_001));
    await writeFile(path.join(TMP_DIR, "rows-10000.csv"), rowsCsv("TENK", 10_000));
    // 前の回の残りがあると mkfifo が失敗するので、先に消す
    await rm(path.join(TMP_DIR, "pipe.csv"), { force: true });
    execFileSync("mkfifo", [path.join(TMP_DIR, "pipe.csv")]);
    // `~/` の場所の確認用。終わったら消す
    await mkdir(HOME_DIR, { recursive: true });
    await copyFile(path.join(CSV_DIR, "csv-e2e", "home.csv"), HOME_CSV);
  });
  after(async () => {
    await api.close();
    await unlink(HOME_CSV).catch(() => undefined);
    await rmdir(HOME_DIR).catch(() => undefined);
    await rm(TMP_DIR, { recursive: true, force: true });
  });

  // 起動時の設定の検査の通知は、ほかの通知に埋もれる前に、最初に読む
  it("末尾が .csv でない、Backlog 以外の URL、ユーザー設定の相対パスの案件は出ず、通知に場所が出ない(US4-1、US4-6、US4-8、FR-012)", async () => {
    const labels = await projectLabels();
    for (const name of ["案件CSV場所-拡張子", "案件CSV場所-GitHub", "案件CSV場所-相対"]) {
      assert.ok(!labels.includes(name), `${name} が一覧に出ています`);
    }
    // 通知は起動の少しあとに出るので、3つそろうまで待つ
    const expected = ["案件CSV場所-拡張子", "案件CSV場所-GitHub", "案件CSV場所-相対"].map(
      (name) => `案件「${name}」の sources[0] の形が違います`,
    );
    let messages: string[] = [];
    await VSBrowser.instance.driver
      .wait(async () => {
        messages = await notificationMessages();
        return expected.every((line) => messages.some((text) => text.includes(line)));
      }, 15_000)
      .catch(() => undefined);
    for (const name of ["案件CSV場所-拡張子", "案件CSV場所-GitHub", "案件CSV場所-相対"]) {
      assert.ok(
        messages.some((text) => text.includes(`案件「${name}」の sources[0] の形が違います`)),
        `${name} の通知がありません`,
      );
    }
    assert.ok(messages.every((text) => !text.includes("upper.txt") && !text.includes("relative")));
  });

  it("csv の取得元は、通信もトークンもなしで更新でき、CSV にない課題が外れ、更新時刻はファイルのものになる(FR-001〜FR-004、FR-016)", async () => {
    await selectRow("案件CSV");
    const board = await enterBoard("案件CSV");
    assert.deepEqual(await board.titles(), ["CSV 前回の課題"]);

    await board.click("button.refresh");
    await board.waitUntil(
      async () => (await board.titles()).includes(TITLES[0] ?? ""),
      "CSV の課題が画面に出ませんでした",
    );
    assert.deepEqual((await board.titles()).sort(), TITLES);

    // 偽の API は1回も呼ばれない。環境変数の通知も、失敗の表示も出ない
    assert.equal(api.requests.length, 0);
    assert.equal(await board.has(".error"), false);

    const modified = statSync(path.join(CSV_DIR, "csv", "sample-utf8-lf.csv")).mtime;
    assert.ok((await board.text(".last-updated")).includes(modified.toLocaleString("ja-JP")));
    const page = await board.text("body");
    assert.ok(!page.includes(CSV_DIR));
    await board.close();

    // 呼び出し数の行。ファイルの場所は出さない
    const output = await readOutput();
    assert.ok(output.includes("DEMO(127.0.0.1:18080): CSV を読みました(4 件)"));
    assert.ok(!output.includes(CSV_DIR));
  });

  it("全部取り直すと、ファイルを読み直して置き換え、課題の文字は HTML として扱われない(refetch-all-tasks/refetch-every-task、FR-017)", async () => {
    await selectRow("案件CSV2");
    const before = await enterBoard("案件CSV2");
    assert.deepEqual(await before.titles(), ["CSV2 前回の課題"]);
    await before.close();

    await runRefetchAll();
    const board = await enterBoard("案件CSV2");
    await board.waitUntil(
      async () =>
        (await board.titles()).length === 1 && !(await board.titles()).includes("CSV2 前回の課題"),
      "全部取り直しの結果が画面に出ませんでした",
    );
    assert.deepEqual(await board.titles(), ["<img src=x onerror=alert(1)>見出し"]);
    assert.equal(await board.has("tbody img"), false);
    await board.close();

    // CSV の取得元に、偽の API の呼び出しは0回
    assert.equal(
      api.requests.filter((r) => r.url.includes("/DEMO") || r.url.includes("/MARK")).length,
      0,
    );
    const output = await readOutput();
    assert.ok(output.includes("MARK(127.0.0.1:18080): CSV を読みました(1 件)"));
    assert.ok(!output.includes(CSV_DIR));
  });

  it("読めない CSV は前回のまま残り、通知は取得元の名前と文だけで、中身と場所が出ない(US3-1、2、3、8、9、SC-004)", async () => {
    await selectRow("案件CSV失敗");
    // 全部取り直しの回の行も出力にあるので、この更新のあとに足された行だけを数える。
    // 出力は課題の画面に入る前に読む(画面の中からは出力の欄を操作できない)
    const earlier = await readOutput();
    const board = await enterBoard("案件CSV失敗");
    const before = (await board.titles()).sort();
    assert.equal(before.length, 6);
    await board.click("button.refresh");
    await board.waitUntil(async () => await board.has(".error"), "失敗の表示が出ませんでした");

    // ファイルがない、列が足りない、10 MB 超、データ行 10,001 件、全行が別のプロジェクト、名前付きパイプ。どれも前回のまま
    assert.deepEqual((await board.titles()).sort(), before);
    const page = await board.text("body");
    assert.ok(!page.includes(TMP_DIR));
    assert.ok(!page.includes("aaaa"));
    await board.close();

    const output = await readOutput();
    const added = output.slice(earlier.length);
    const notes = added.split("\n").filter((line) => line.includes("案件CSV失敗:"));
    assert.equal(notes.filter((line) => line.includes("CSV を読めません")).length, 4);
    assert.equal(notes.filter((line) => line.includes("CSV の形が違います")).length, 2);
    for (const name of ["MISS", "SHAPE", "BIG", "ROWS", "ELSE", "PIPE"]) {
      assert.ok(
        notes.some((line) => line.includes(`${name}(127.0.0.1:18080)`)),
        name,
      );
    }
    assert.ok(!output.includes(TMP_DIR));
    assert.ok(!output.includes(CSV_DIR));
    // 別の案件の 0 件の CSV(全部取り直しで読んだもの)は数えない
    assert.ok(!added.includes("CSV を読みました(0 件)"));
    assert.equal(
      api.requests.filter((r) => /\/(MISS|SHAPE|BIG|ROWS|ELSE|PIPE)/.test(r.url)).length,
      0,
    );
  });

  it("飛ばす行は数だけを通知し、同じキーは新しい方を使い、データ行 0 件は 0 件で置き換える(US3-4、5、6、7)", async () => {
    await selectRow("案件CSV飛ばす");
    const board = await enterBoard("案件CSV飛ばす");
    await board.click("button.refresh");
    await board.waitUntil(
      async () => (await board.titles()).includes("残る課題1"),
      "CSV の課題が画面に出ませんでした",
    );
    // SKIP は2件、DUP は新しい方と別の課題の2件、EMPTY は0件
    assert.deepEqual((await board.titles()).sort(), [
      "別の課題",
      "新しい題名",
      "残る課題1",
      "残る課題2",
    ]);
    await board.close();

    const output = await readOutput();
    // 空の件名、数字でない状態ID、別のプロジェクトのキーの3行
    assert.ok(output.includes("案件CSV飛ばす: SKIP(127.0.0.1:18080): CSV の 3 行を飛ばしました"));
    // 同じキーの古い方は数えず、通知も出ない
    assert.ok(!output.includes("DUP(127.0.0.1:18080): CSV の"));
    assert.ok(!output.includes("EMPTY(127.0.0.1:18080): CSV の"));
    assert.ok(!output.includes("古い題名"));
    assert.ok(!output.includes("状態IDが数字でない"));
  });

  it("データ行がちょうど 10,000 件の CSV は読める(US3-3)", async () => {
    await selectRow("案件CSV1万");
    const board = await enterBoard("案件CSV1万");
    await board.click("button.refresh");
    await board.waitUntil(
      async () => !(await board.titles()).includes("前回の課題 TENK"),
      "CSV の課題が画面に出ませんでした",
    );
    assert.equal(await board.has(".error"), false);
    await board.close();
    assert.ok((await readOutput()).includes("TENK(127.0.0.1:18080): CSV を読みました(10000 件)"));
  });

  it("csv と API の取得元がある案件で、csv だけが失敗しても、API の取得元は取れる(US3-11)", async () => {
    await selectRow("案件CSV混在");
    const board = await enterBoard("案件CSV混在");
    await board.click("button.refresh");
    await board.waitUntil(
      async () => (await board.titles()).includes("混在 新しい題名"),
      "API の取得元の課題が画面に出ませんでした",
    );
    // CSV の取得元は前回のまま
    assert.ok((await board.titles()).includes("前回の課題 MIXC"));
    await board.close();
    const output = await readOutput();
    assert.ok(output.includes("案件CSV混在: MIXC(127.0.0.1:18080): CSV を読めません"));
    assert.ok(!output.includes(TMP_DIR));
  });

  it("末尾が .CSV でも読める(US4-2)", async () => {
    await selectRow("案件CSV場所-大文字");
    const board = await enterBoard("案件CSV場所-大文字");
    await board.click("button.refresh");
    await board.waitUntil(
      async () => (await board.titles()).includes("大文字の拡張子の課題"),
      "CSV の課題が画面に出ませんでした",
    );
    await board.close();
  });

  it("~/ で始まる場所は、ホームからの場所として読める(US4-3)", async () => {
    await selectRow("案件CSV場所-ホーム");
    const board = await enterBoard("案件CSV場所-ホーム");
    await board.click("button.refresh");
    await board.waitUntil(
      async () => (await board.titles()).includes("ホームの課題"),
      "CSV の課題が画面に出ませんでした",
    );
    await board.close();
    // 混在の案件の GitHub の呼び出しはあるので、この取得元の分だけを見る
    assert.equal(api.requests.filter((r) => r.url.includes("HOMEQ")).length, 0);
    assert.ok(!(await readOutput()).includes(HOME_DIR));
  });
});
