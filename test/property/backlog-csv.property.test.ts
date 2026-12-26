import { readdirSync, readFileSync } from "node:fs";
import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { decodeCsv, parseBacklogCsv } from "../../src/core/backlog-csv";

const SOURCE = { host: "example.backlog.com", projectKey: "DEMO" };
const FIXTURES = "test/fixtures/csv";

// Shift_JIS の2バイトの文字を、デコーダーから逆引きして作る(エンコーダーは標準にないため)
const SJIS_CHARS = new Map<string, number[]>();
{
  const decoder = new TextDecoder("shift_jis", { fatal: true });
  const leads = [
    ...Array.from({ length: 0x1f }, (_v, i) => 0x81 + i),
    ...Array.from({ length: 0x10 }, (_v, i) => 0xe0 + i),
  ];
  for (const lead of leads) {
    for (let trail = 0x40; trail <= 0xfc; trail += 1) {
      if (trail === 0x7f) continue;
      try {
        const char = decoder.decode(new Uint8Array([lead, trail]));
        if (Array.from(char).length === 1 && !SJIS_CHARS.has(char))
          SJIS_CHARS.set(char, [lead, trail]);
      } catch {
        // その組はない
      }
    }
  }
}
const sjisChars = [...SJIS_CHARS.keys()].filter((c) => !/[\s",\\]/.test(c));

function encodeSjis(text: string): Uint8Array {
  const out: number[] = [];
  for (const char of text) {
    const pair = SJIS_CHARS.get(char);
    if (pair !== undefined) out.push(...pair);
    else out.push(char.charCodeAt(0));
  }
  return new Uint8Array(out);
}

type Form = "utf8" | "utf8-bom" | "sjis";

function encode(text: string, form: Form): Uint8Array {
  if (form === "sjis") return encodeSjis(text);
  const body = new TextEncoder().encode(text);
  return form === "utf8-bom" ? new Uint8Array([0xef, 0xbb, 0xbf, ...body]) : body;
}

const japanese = fc
  .array(fc.constantFrom(...sjisChars), { minLength: 1, maxLength: 20 })
  .map((chars) => chars.join(""));
const ascii = fc.stringMatching(/^[A-Za-z0-9 ]{0,10}$/);
const value = fc.oneof(japanese, ascii);
const formArb = fc.constantFrom<Form>("utf8", "utf8-bom", "sjis");

test.prop([fc.array(value, { maxLength: 8 }), formArb])(
  "日本語を含む任意の値で、decodeCsv の結果が元の文字列に戻る",
  (parts, form) => {
    // Backlog の CSV はいつも見出しの行から始まる。短い Shift_JIS の値は、たまたま
    // UTF-8 としても読めることがある(例: 「羞、」)ので、見出しの行を先に置く
    const text = `キー,件名\n${parts.join(",")}`;
    expect(decodeCsv(encode(text, form))).toBe(text);
  },
);

const titleArb = fc.array(japanese, { minLength: 1, maxLength: 3 }).map((p) => p.join(""));
const rowArb = fc.record({
  number: fc.integer({ min: 1, max: 999 }),
  title: titleArb,
  statusId: fc.integer({ min: 1, max: 4 }),
  assignee: fc.oneof(fc.constant(""), japanese),
  day: fc.integer({ min: 1, max: 28 }),
  comment: japanese,
});

type Row = {
  number: number;
  title: string;
  statusId: number;
  assignee: string;
  day: number;
  comment: string;
};

function build(rows: Row[], eol: string): string {
  const header = "キー,件名,詳細,状態ID,状態,担当者,開始日,期限日,更新日,コメント1";
  const lines = rows.map((r) => {
    const day = String(r.day).padStart(2, "0");
    return [
      `DEMO-${String(r.number)}`,
      r.title,
      "",
      String(r.statusId),
      "状態",
      r.assignee,
      `2026/01/${day}`,
      "",
      `2026/02/${day} 10:00`,
      r.comment,
    ].join(",");
  });
  return [header, ...lines].join(eol);
}

test.prop([fc.array(rowArb, { minLength: 1, maxLength: 6 })])(
  "同じ中身は、文字の形と区切りの組み合わせによらず、同じ tasks になる",
  (rows) => {
    const base = parseBacklogCsv(decodeCsv(encode(build(rows, "\n"), "utf8")), SOURCE);
    for (const form of ["utf8", "utf8-bom", "sjis"] as const) {
      for (const eol of ["\n", "\r\n"]) {
        const got = parseBacklogCsv(decodeCsv(encode(build(rows, eol), form)), SOURCE);
        expect(got).toEqual(base);
      }
    }
  },
);

describe("作り物の CSV(3つの文字の形と2つの区切り)", () => {
  it("6つのファイルから同じ tasks が出る", () => {
    const files = readdirSync(FIXTURES).filter((name) => name.endsWith(".csv"));
    expect(files).toHaveLength(6);
    const results = files.map((name) =>
      parseBacklogCsv(decodeCsv(new Uint8Array(readFileSync(`${FIXTURES}/${name}`))), SOURCE),
    );
    const first = results[0];
    expect(first).not.toBe("shape");
    for (const result of results) expect(result).toEqual(first);
  });
});
