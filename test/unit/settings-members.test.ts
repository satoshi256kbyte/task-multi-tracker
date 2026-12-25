import { describe, expect, it } from "vitest";
import { readMembers } from "../../src/config/settings";

function read(value: unknown, workspace?: unknown, trusted = false) {
  return readMembers(
    { inspect: () => ({ globalValue: value, workspaceValue: workspace }) },
    trusted,
  );
}

describe("readMembers", () => {
  it("正しい行はそのまま返し、通知は出ない", () => {
    const rows = [{ name: "山田 太郎", accounts: ["Taro Yamada", "tyamada"] }];
    expect(read(rows)).toEqual({ members: rows, issues: [] });
  });

  it("未設定は空", () => {
    expect(read(undefined)).toEqual({ members: [], issues: [] });
  });

  it("信頼していなければ、ワークスペースの設定は読まない(FR-010)", () => {
    expect(read(undefined, [{ name: "悪い", accounts: ["x"] }]).members).toEqual([]);
    const rows = [{ name: "山田", accounts: ["a"] }];
    expect(read(rows, [{ name: "悪い", accounts: ["x"] }]).members).toEqual(rows);
  });

  it("信頼していれば、ワークスペースの設定だけを使う(空の配列も「ある」)", () => {
    const rows = [{ name: "山田", accounts: ["a"] }];
    const ws = [{ name: "佐藤", accounts: ["b"] }];
    expect(read(rows, ws, true).members).toEqual(ws);
    expect(read(rows, [], true).members).toEqual([]);
    expect(read(rows, undefined, true).members).toEqual(rows);
  });

  it("配列でなければ空にして、場所だけ通知する", () => {
    expect(read({ name: "x" })).toEqual({ members: [], issues: ["members"] });
  });

  it("name が空、100文字超の行を捨てる", () => {
    const result = read([
      { name: "", accounts: ["a"] },
      { name: "x".repeat(101), accounts: ["secret-value"] },
      { name: "x".repeat(100), accounts: ["b"] },
    ]);
    expect(result.members.map((m) => m.name)).toEqual(["x".repeat(100)]);
    expect(result.issues).toEqual(["members[0].name", "members[1].name"]);
  });

  it("name が重なるときは上を残す", () => {
    const result = read([
      { name: "山田", accounts: ["a"] },
      { name: "鈴木", accounts: ["b"] },
      { name: "山田", accounts: ["c"] },
    ]);
    expect(result.members.map((m) => m.accounts[0])).toEqual(["a", "b"]);
    expect(result.issues).toEqual(["members[2].name"]);
  });

  it("accounts が空、配列でないとき捨てる", () => {
    const result = read([{ name: "A", accounts: [] }, { name: "B" }]);
    expect(result.members).toEqual([]);
    expect(result.issues).toEqual(["members[0].accounts", "members[1].accounts"]);
  });

  it("accounts の要素が文字列でない、またはそろえると空なら、その行を捨てる", () => {
    const result = read([
      { name: "A", accounts: ["ok", 3] },
      { name: "B", accounts: ["ok", "- ?"] },
    ]);
    expect(result.members).toEqual([]);
    expect(result.issues).toEqual(["members[0].accounts[1]", "members[1].accounts[1]"]);
  });

  it("行がオブジェクトでなければ場所だけ通知する", () => {
    const result = read(["x", null]);
    expect(result.members).toEqual([]);
    expect(result.issues).toEqual(["members[0]", "members[1]"]);
  });

  it("通知に設定の値が入らない", () => {
    const result = read([
      { name: "", accounts: ["TOP-SECRET"] },
      { name: "N", accounts: [42] },
    ]);
    expect(result.issues.join()).not.toContain("TOP-SECRET");
    expect(result.issues.join()).not.toContain("42");
  });
});
