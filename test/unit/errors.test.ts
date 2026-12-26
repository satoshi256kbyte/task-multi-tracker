import { describe, expect, it } from "vitest";
import {
  createSourceError,
  describeSourceError,
  describeSkippedRows,
  SourceFailure,
  type SourceErrorKind,
} from "../../src/core/errors";

const kinds: SourceErrorKind[] = [
  "auth",
  "notFound",
  "rateLimit",
  "http",
  "network",
  "timeout",
  "redirect",
  "forbiddenUrl",
  "invalidResponse",
  "missingToken",
  "missingCredentials",
  "csvUnreadable",
  "csvShape",
];

describe("describeSourceError", () => {
  it.each(kinds)("%s の文は、取得元の表示名を含む日本語になる", (kind) => {
    const text = describeSourceError(createSourceError(kind, "org/repo", 500));
    expect(text).toContain("org/repo");
    expect(text).toMatch(/[ぁ-ん]/);
  });

  it("HTTP の状態の番号を文に入れる", () => {
    expect(describeSourceError(createSourceError("http", "PROJ_A", 503))).toContain("503");
    expect(describeSourceError(createSourceError("rateLimit", "PROJ_A", 429))).toContain("429");
  });

  it("認証の失敗では、トークンの期限切れを伝える", () => {
    expect(describeSourceError(createSourceError("auth", "PROJ_A", 401))).toContain("期限切れ");
  });

  it("上限に届いたときは、時間をおいてもう一度押すよう伝える", () => {
    expect(describeSourceError(createSourceError("rateLimit", "PROJ_A", 429))).toContain(
      "時間をおいて",
    );
  });

  it("状態の番号がないときは、番号を書かない", () => {
    expect(describeSourceError(createSourceError("network", "PROJ_A"))).not.toMatch(/\d/);
  });

  it("足りない環境変数の名前を文に入れる", () => {
    const error = createSourceError("missingToken", "org/repo", undefined, ["GITHUB_TOKEN"]);
    expect(error).toEqual({
      kind: "missingToken",
      sourceLabel: "org/repo",
      envNames: ["GITHUB_TOKEN"],
    });
    expect(describeSourceError(error)).toContain("GITHUB_TOKEN");
  });

  it("探した名前が2つなら「A と B」の形で文に入れる。値は入らない", () => {
    const error = createSourceError("missingToken", "org/repo", undefined, [
      "GITHUB_TOKEN_ACME",
      "GITHUB_TOKEN",
    ]);
    expect(describeSourceError(error)).toContain("GITHUB_TOKEN_ACME と GITHUB_TOKEN");
    expect(JSON.stringify(error)).not.toMatch(/secret/);
  });

  it("エラーの値は、種類と表示名と番号だけを持つ", () => {
    expect(createSourceError("http", "a", 500)).toEqual({
      kind: "http",
      sourceLabel: "a",
      status: 500,
    });
    expect(createSourceError("network", "a")).toEqual({ kind: "network", sourceLabel: "a" });
  });
});

describe("待つ時間(FR-005、FR-006)", () => {
  it("waitMinutes があるときは、あと n 分と伝える", () => {
    const error = createSourceError("rateLimit", "PROJ_A", 429, undefined, 5);
    expect(error.waitMinutes).toBe(5);
    expect(describeSourceError(error)).toContain("あと 5 分ほど待ってからもう一度押してください");
  });

  it("waitMinutes がないときは、今の文のままで、項目も付けない", () => {
    const error = createSourceError("rateLimit", "PROJ_A", 429);
    expect(error).toEqual({ kind: "rateLimit", sourceLabel: "PROJ_A", status: 429 });
    expect(describeSourceError(error)).toContain("時間をおいてもう一度押してください");
    expect(describeSourceError(error)).not.toContain("あと");
  });

  it("上限の文に、URL とトークンが入らない", () => {
    const text = describeSourceError(createSourceError("rateLimit", "host/org", 403, undefined, 3));
    expect(text).not.toMatch(/https?:/);
    expect(text).not.toContain("apiKey");
    expect(text).not.toContain("SECRET");
  });
});

describe("SourceFailure", () => {
  it("エラーの値を持ち、文は種類だけにする", () => {
    const failure = new SourceFailure(createSourceError("auth", "org/repo", 401));
    expect(failure).toBeInstanceOf(Error);
    expect(failure.error).toEqual({ kind: "auth", sourceLabel: "org/repo", status: 401 });
    expect(failure.message).toBe("auth");
  });
});

describe("CSV の文(FR-012)", () => {
  it("読めない、形が違う、飛ばした行の文は、名前と数だけで作る", () => {
    expect(describeSourceError(createSourceError("csvUnreadable", "PROJ_A"))).toBe(
      "PROJ_A: CSV を読めません",
    );
    expect(describeSourceError(createSourceError("csvShape", "PROJ_A"))).toBe(
      "PROJ_A: CSV の形が違います",
    );
    expect(describeSkippedRows("PROJ_A", 3)).toBe("PROJ_A: CSV の 3 行を飛ばしました");
  });

  it("文にパスや errno の文が入らない", () => {
    for (const text of [
      describeSourceError(createSourceError("csvUnreadable", "PROJ_A")),
      describeSourceError(createSourceError("csvShape", "PROJ_A")),
      describeSkippedRows("PROJ_A", 1),
    ]) {
      expect(text).not.toMatch(/[/\\]|ENOENT|EACCES|errno/);
    }
  });
});
