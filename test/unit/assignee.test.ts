import { describe, expect, it } from "vitest";
import {
  buildAssigneeIndex,
  compareCodePoints,
  listPeople,
  normalizeKey,
  resolve,
} from "../../src/core/assignee";
import type { Member } from "../../src/core/assignee";

describe("normalizeKey", () => {
  it("半角と全角の空白を取り除く", () => {
    expect(normalizeKey("Taro Yamada")).toBe("taroyamada");
    expect(normalizeKey("山田\u3000太郎")).toBe("山田太郎");
  });

  it("ASCII の記号を取り除く", () => {
    expect(normalizeKey("a!b/c:d@e[f`g{h~i")).toBe("abcdefghi");
    expect(normalizeKey("taro_yamada-01.x")).toBe("taroyamada01x");
  });

  it("大文字小文字をそろえる", () => {
    expect(normalizeKey("TaroYAMADA")).toBe("taroyamada");
  });

  it("全角の記号は残る", () => {
    expect(normalizeKey("山田・太郎")).toBe("山田・太郎");
    expect(normalizeKey("Ａ")).toBe("ａ");
  });

  it("そろえた結果が空になることがある", () => {
    expect(normalizeKey("- ?")).toBe("");
    expect(normalizeKey("")).toBe("");
  });
});

const members: Member[] = [
  { name: "山田 太郎", accounts: ["Taro Yamada", "tyamada01"] },
  { name: "鈴木 花子", accounts: ["hanako-s"] },
  { name: "佐藤 次郎", accounts: ["Hanako_S"] },
];

describe("buildAssigneeIndex と resolve(対応表)", () => {
  const index = buildAssigneeIndex(
    [
      { assignee: "taro-yamada", service: "github" },
      { assignee: "Taro Yamada", service: "backlog" },
    ],
    members,
  );

  it("そろえた文字列が同じなら、メンバーの name にする", () => {
    expect(resolve(index, "taro-yamada").name).toBe("山田 太郎");
    expect(resolve(index, "TYAMADA01").name).toBe("山田 太郎");
  });

  it("複数のメンバーに当てはまるときは、上のメンバーが勝つ", () => {
    expect(resolve(index, "hanako.s").name).toBe("鈴木 花子");
  });

  it("name だけでは照合しない", () => {
    expect(resolve(index, "山田 太郎").name).toBe("山田 太郎");
    const only = buildAssigneeIndex([], [{ name: "山田 太郎", accounts: ["tyamada01"] }]);
    expect(resolve(only, "山田 太郎").name).toBe("山田 太郎");
    const other = buildAssigneeIndex([], [{ name: "別名", accounts: ["x1"] }]);
    expect(resolve(other, "別名").name).toBe("別名");
    expect(resolve(other, "別名").tip).toBeNull();
  });

  it("担当 null のときだけ null、合わない担当者は元の表記", () => {
    expect(resolve(index, null)).toEqual({ name: null, tip: null });
    expect(resolve(index, "Someone Else")).toEqual({ name: "Someone Else", tip: null });
  });

  it("100文字を超える表記は100文字で切って … を付ける", () => {
    const long = "あ".repeat(150);
    const { name } = resolve(index, long);
    expect(name).toBe(`${"あ".repeat(100)}…`);
    expect(resolve(index, "あ".repeat(100)).name).toBe("あ".repeat(100));
  });

  it("そろえた文字列が空になる表記はメンバーに当てはまらない", () => {
    expect(resolve(index, "-").name).toBe("-");
  });
});

describe("自動の組(対応表にない担当者)", () => {
  const entries = [
    { assignee: "Taro-Yamada", service: "github" as const },
    { assignee: "taro yamada", service: "backlog" as const },
    { assignee: "TARO_YAMADA", service: "gitlab" as const },
    { assignee: "同じ表記", service: "github" as const },
    { assignee: "同じ表記", service: "gitlab" as const },
  ];
  const index = buildAssigneeIndex(entries, []);

  it("組の表示名は元の表記のコードポイント順で最小", () => {
    expect(resolve(index, "TARO_YAMADA").name).toBe("TARO_YAMADA");
    expect(resolve(index, "taro yamada").name).toBe("TARO_YAMADA");
  });

  it("UTF-16 順と違う例: 絵文字(U+1F600)は U+FF21 より後になる", () => {
    const wide = buildAssigneeIndex(
      [
        { assignee: "\u{1F600}a", service: "github" },
        { assignee: "\uFF21a", service: "gitlab" },
      ],
      [],
    );
    // 正規化後はどちらも別の文字なので別の組。同じ組で順を見るため、記号だけ違う例も使う
    expect(resolve(wide, "\u{1F600}a").name).toBe("\u{1F600}a");
    const same = buildAssigneeIndex(
      [
        { assignee: "\u{1F600}-a", service: "github" },
        { assignee: "\uFF21\uFF21", service: "gitlab" },
        { assignee: "\uFF21\uFF21!", service: "github" },
      ],
      [],
    );
    // "ＡＡ" と "ＡＡ!" は同じ組。短いほうが先
    expect(resolve(same, "\uFF21\uFF21!").name).toBe("\uFF21\uFF21");
    expect(compareCodePoints("\u{1F600}", "\uFF21")).toBeGreaterThan(0);
  });

  it("元の表記が2種類以上の組だけ tip が付く", () => {
    expect(resolve(index, "taro yamada").tip).toBe(
      "TARO_YAMADA(GitLab)、Taro-Yamada(GitHub)、taro yamada(Backlog)",
    );
    expect(resolve(index, "同じ表記").tip).toBeNull();
  });

  it("listPeople の並び: 対応表の人、自動の人、決まらない人", () => {
    const people = listPeople(
      buildAssigneeIndex(
        [
          { assignee: "zed", service: "github" },
          { assignee: "Bob", service: "github" },
          { assignee: "bob.", service: "gitlab" },
          { assignee: "Alice", service: "backlog" },
          { assignee: "alice", service: "github" },
          { assignee: "-", service: "github" },
          { assignee: "?", service: "gitlab" },
          { assignee: "t1", service: "github" },
          { assignee: null, service: "github" },
        ],
        [
          { name: "二番", accounts: ["x"] },
          { name: "一番", accounts: ["t1"] },
        ],
      ),
    );
    expect(people.map((p) => [p.kind, p.displayName, p.auto])).toEqual([
      ["member", "二番", false],
      ["member", "一番", false],
      ["auto", "Alice", true],
      ["auto", "Bob", true],
      ["unmatched", "-", false],
      ["unmatched", "?", false],
      ["unmatched", "zed", false],
    ]);
    expect(people[1]?.spellings).toEqual([{ spelling: "t1", service: "github" }]);
  });

  it("同じ表示名の別人は別の行になる", () => {
    const people = listPeople(
      buildAssigneeIndex(
        [
          { assignee: "-", service: "github" },
          { assignee: "-", service: "gitlab" },
          { assignee: "?", service: "github" },
        ],
        [{ name: "-", accounts: ["a1"] }],
      ),
    );
    expect(people.map((p) => p.displayName)).toEqual(["-", "-", "?"]);
    expect(people[1]?.spellings).toEqual([
      { spelling: "-", service: "github" },
      { spelling: "-", service: "gitlab" },
    ]);
  });
});

describe("決まらない担当者(US3)", () => {
  const index = buildAssigneeIndex(
    [
      { assignee: " ", service: "github" },
      { assignee: "", service: "gitlab" },
      { assignee: "-", service: "backlog" },
      { assignee: "--", service: "github" },
      { assignee: "山田・太郎", service: "github" },
      { assignee: "山田太郎", service: "gitlab" },
      { assignee: null, service: "github" },
    ],
    [],
  );

  it("記号だけ・空文字・空白だけの表記は、元の表記のまま返る", () => {
    expect(resolve(index, "-")).toEqual({ name: "-", tip: null });
    expect(resolve(index, "--")).toEqual({ name: "--", tip: null });
    expect(resolve(index, "")).toEqual({ name: "", tip: null });
    expect(resolve(index, " ")).toEqual({ name: " ", tip: null });
  });

  it("空どうしや記号だけの表記は、一覧で別の人になる", () => {
    const people = listPeople(index).filter((p) => p.kind === "unmatched");
    expect(people.map((p) => p.displayName)).toEqual([
      "",
      " ",
      "-",
      "--",
      "山田・太郎",
      "山田太郎",
    ]);
    expect(people.every((p) => !p.auto)).toBe(true);
  });

  it("担当 null は null のまま", () => {
    expect(resolve(index, null)).toEqual({ name: null, tip: null });
  });

  it("全角の記号の違いは別の人", () => {
    expect(resolve(index, "山田・太郎").name).toBe("山田・太郎");
    expect(resolve(index, "山田太郎").name).toBe("山田太郎");
    expect(resolve(index, "山田・太郎").tip).toBeNull();
  });
});
