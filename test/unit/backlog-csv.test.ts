import { describe, expect, it } from "vitest";
import { decodeCsv, parseBacklogCsv, rowToTask } from "../../src/core/backlog-csv";

const SOURCE = { host: "example.backlog.com", projectKey: "DEMO" };
const HEADER = "キー,件名,詳細,状態ID,状態,担当者,開始日,期限日,更新日";

function csv(...rows: string[]): string {
  return [HEADER, ...rows].join("\n");
}

function row(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    キー: "DEMO-1",
    件名: "件名1",
    詳細: "",
    状態ID: "1",
    状態: "未対応",
    担当者: "テスト太郎",
    開始日: "2026/01/05",
    期限日: "2026/01/20",
    更新日: "2026/01/10 09:30",
    ...overrides,
  };
}

function ok(value: ReturnType<typeof rowToTask>) {
  if (value === "skip") throw new Error("skipped");
  return value;
}

describe("decodeCsv: 文字の形(FR-005)", () => {
  const text = "キー,件名\nDEMO-1,日本語";
  const utf8 = new TextEncoder().encode(text);

  it("BOM のない UTF-8 を読む", () => {
    expect(decodeCsv(utf8)).toBe(text);
  });

  it("BOM のある UTF-8 を読み、BOM を値に入れない", () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...utf8]);
    expect(decodeCsv(bytes)).toBe(text);
  });

  it("UTF-8 で読めなければ Shift_JIS で読む", () => {
    // 「日本」を Shift_JIS にしたバイト列
    const bytes = new Uint8Array([0x93, 0xfa, 0x96, 0x7b]);
    expect(decodeCsv(bytes)).toBe("日本");
  });

  it("0バイトと BOM だけは空の文字列にする", () => {
    expect(decodeCsv(new Uint8Array([]))).toBe("");
    expect(decodeCsv(new Uint8Array([0xef, 0xbb, 0xbf]))).toBe("");
  });

  it("どちらでも意味のない文字でも、例外にせず文字列を返す", () => {
    expect(typeof decodeCsv(new Uint8Array([0xff, 0xff, 0xfe]))).toBe("string");
  });
});

describe("rowToTask: 列の対応(docs/外部API.md)", () => {
  it("列を Task の項目にする", () => {
    const task = ok(rowToTask(row(), SOURCE));
    expect(task).toMatchObject({
      id: "backlog:example.backlog.com/DEMO-1",
      kind: "issue",
      service: "backlog",
      title: "件名1",
      status: "未対応",
      closed: false,
      // 完了日の列はないので null
      closedAt: null,
      assignee: "テスト太郎",
      start: "2026-01-05",
      due: "2026-01-20",
      url: "https://example.backlog.com/view/DEMO-1",
      review: null,
    });
    expect(task.updatedAt).toBe(new Date(2026, 0, 10, 9, 30).toISOString());
  });

  it("状態ID が 4 のときだけ closed にする", () => {
    expect(ok(rowToTask(row({ 状態ID: "4" }), SOURCE)).closed).toBe(true);
    expect(ok(rowToTask(row({ 状態ID: "3" }), SOURCE)).closed).toBe(false);
  });

  it("空の担当者は担当者なしにする", () => {
    expect(ok(rowToTask(row({ 担当者: "" }), SOURCE)).assignee).toBeNull();
  });

  it("空の開始日と期限日は null にする", () => {
    const task = ok(rowToTask(row({ 開始日: "", 期限日: "" }), SOURCE));
    expect(task.start).toBeNull();
    expect(task.due).toBeNull();
  });

  it("値の中の文字の \\n を改行に戻す", () => {
    const task = ok(rowToTask(row({ 件名: "一行目\\n二行目" }), SOURCE));
    expect(task.title).toBe("一行目\n二行目");
  });

  it.each([
    ["キーの形が違う", { キー: "demo1" }],
    ["別のプロジェクトのキー", { キー: "OTHER-1" }],
    ["キーに階層が付く", { キー: "DEMO-1/../x" }],
    ["キーに問い合わせが付く", { キー: "DEMO-1?a=b" }],
    ["キーが空", { キー: "" }],
    ["件名が空", { 件名: "" }],
    ["状態ID が整数でない", { 状態ID: "x" }],
    ["更新日が空", { 更新日: "" }],
    ["更新日の形が違う", { 更新日: "2026-01-10" }],
    ["開始日の形が違う", { 開始日: "2026-01-05" }],
    ["期限日の形が違う", { 期限日: "2026/1/2" }],
  ])("飛ばす: %s", (_name, overrides) => {
    expect(rowToTask(row(overrides), SOURCE)).toBe("skip");
  });
});

describe("parseBacklogCsv", () => {
  it("行を課題にして、飛ばした行の数を返す", () => {
    const result = parseBacklogCsv(
      csv(
        "DEMO-1,件名1,,1,未対応,,,,2026/01/10 09:30",
        "DEMO-2,,,1,未対応,,,,2026/01/10 09:30",
        "DEMO-3,件名3,,4,完了,,,,2026/01/11 09:30",
      ),
      SOURCE,
    );
    if (typeof result === "string") throw new Error(result);
    expect(result.tasks.map((t) => t.id)).toEqual([
      "backlog:example.backlog.com/DEMO-1",
      "backlog:example.backlog.com/DEMO-3",
    ]);
    expect(result.skipped).toBe(1);
  });

  it("CRLF でも同じ", () => {
    const result = parseBacklogCsv(
      csv("DEMO-1,件名1,,1,未対応,,,,2026/01/10 09:30").replaceAll("\n", "\r\n"),
      SOURCE,
    );
    if (typeof result === "string") throw new Error(result);
    expect(result.tasks).toHaveLength(1);
  });

  it("1行目に必要な列が足りなければ形の違い", () => {
    expect(parseBacklogCsv("キー,件名\nDEMO-1,件名", SOURCE)).toBe("shape");
    expect(parseBacklogCsv("", SOURCE)).toBe("shape");
  });

  it("データ行が0件なら、課題0件で飛ばした行も0", () => {
    expect(parseBacklogCsv(HEADER, SOURCE)).toEqual({ tasks: [], skipped: 0 });
  });

  it("データ行があるのに1行も使えなければ形の違い", () => {
    expect(parseBacklogCsv(csv("OTHER-1,件名,,1,未対応,,,,2026/01/10 09:30"), SOURCE)).toBe(
      "shape",
    );
  });

  it("同じキーが2行あれば更新日が新しい方を使い、飛ばした行に数えない", () => {
    const result = parseBacklogCsv(
      csv(
        "DEMO-1,古い,,1,未対応,,,,2026/01/10 09:30",
        "DEMO-1,新しい,,1,未対応,,,,2026/01/12 09:30",
        "DEMO-1,さらに古い,,1,未対応,,,,2026/01/01 09:30",
      ),
      SOURCE,
    );
    if (typeof result === "string") throw new Error(result);
    expect(result.tasks.map((t) => t.title)).toEqual(["新しい"]);
    expect(result.skipped).toBe(0);
  });

  it("引用符で囲んだ値の中のカンマと文字の \\n を読む", () => {
    const result = parseBacklogCsv(
      csv('DEMO-1,"a,b",1行目\\n2行目,1,未対応,,,,2026/01/10 09:30'),
      SOURCE,
    );
    if (typeof result === "string") throw new Error(result);
    expect(result.tasks[0]?.title).toBe("a,b");
  });
});

describe("参照の取り出し(FR-008)", () => {
  it("件名と詳細は refs、コメントは commentRefs に入れる", () => {
    const task = ok(
      rowToTask(
        row({
          件名: "DEMO-2 を見る",
          詳細: "DEMO-3 も",
          コメント1: "x\\nDEMO-4",
          コメント2: "DEMO-5",
        }),
        SOURCE,
      ),
    );
    expect(task.refs).toEqual(["backlog-key:DEMO-2", "backlog-key:DEMO-3"]);
    expect(task.commentRefs).toEqual(["backlog-key:DEMO-4", "backlog-key:DEMO-5"]);
  });

  it("コメントの文は Task のどこにも残らない", () => {
    const task = ok(rowToTask(row({ コメント1: "ひみつの文章 DEMO-9" }), SOURCE));
    expect(JSON.stringify(task)).not.toContain("ひみつの文章");
  });

  it("入力は文頭 10,000 文字まで", () => {
    const pad = "あ".repeat(9_993);
    const inside = ok(rowToTask(row({ 件名: `${pad} DEMO-7` }), SOURCE));
    expect(inside.refs).toEqual(["backlog-key:DEMO-7"]);
    const outside = ok(rowToTask(row({ 件名: `${pad}あ DEMO-7` }), SOURCE));
    expect(outside.refs).toEqual([]);
  });

  it("参照は1課題50件まで", () => {
    const many = Array.from({ length: 60 }, (_v, i) => `DEMO-${String(i + 100)}`).join(" ");
    expect(ok(rowToTask(row({ 件名: many }), SOURCE)).refs).toHaveLength(50);
    const comments: Record<string, string> = {};
    for (let i = 1; i <= 60; i += 1) comments[`コメント${String(i)}`] = `DEMO-${String(i + 100)}`;
    expect(ok(rowToTask(row(comments), SOURCE)).commentRefs).toHaveLength(50);
  });

  it("コメント200までを読み、201列目以降は読まない", () => {
    const task = ok(rowToTask(row({ コメント200: "DEMO-200", コメント201: "DEMO-201" }), SOURCE));
    expect(task.commentRefs).toEqual(["backlog-key:DEMO-200"]);
  });
});

describe("データ行の数の上限(FR-011)", () => {
  function many(count: number): string {
    const rows = Array.from(
      { length: count },
      (_, i) => `DEMO-${String(i + 1)},件名,,1,未対応,,,,2026/01/10 09:30`,
    );
    return csv(...rows);
  }

  it("10,000 件ちょうどは読める", () => {
    const result = parseBacklogCsv(many(10_000), SOURCE);
    if (result === "shape" || result === "tooManyRows") throw new Error("not ok");
    expect(result.tasks).toHaveLength(10_000);
  });

  it("10,001 件は、形の違いでなく読めない扱いにする", () => {
    expect(parseBacklogCsv(many(10_001), SOURCE)).toBe("tooManyRows");
  });

  it("引用符の中の改行は1件の中に数える", () => {
    const rows = Array.from(
      { length: 10_000 },
      (_, i) => `DEMO-${String(i + 1)},"一行目\n二行目",,1,未対応,,,,2026/01/10 09:30`,
    );
    const result = parseBacklogCsv(csv(...rows), SOURCE);
    if (result === "shape" || result === "tooManyRows") throw new Error("not ok");
    expect(result.tasks).toHaveLength(10_000);
  });

  it("全行が別のプロジェクトのキーなら形の違い", () => {
    expect(
      parseBacklogCsv(
        csv(
          "OTHER-1,件名,,1,未対応,,,,2026/01/10 09:30",
          "OTHER-2,件名,,1,未対応,,,,2026/01/10 09:30",
        ),
        SOURCE,
      ),
    ).toBe("shape");
  });
});
