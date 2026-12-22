import { describe, expect, it } from "vitest";
import {
  createSourceError,
  describeSourceError,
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
    const error = createSourceError("missingToken", "org/repo", undefined, "GITHUB_TOKEN");
    expect(error).toEqual({
      kind: "missingToken",
      sourceLabel: "org/repo",
      envName: "GITHUB_TOKEN",
    });
    expect(describeSourceError(error)).toContain("GITHUB_TOKEN");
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

describe("SourceFailure", () => {
  it("エラーの値を持ち、文は種類だけにする", () => {
    const failure = new SourceFailure(createSourceError("auth", "org/repo", 401));
    expect(failure).toBeInstanceOf(Error);
    expect(failure.error).toEqual({ kind: "auth", sourceLabel: "org/repo", status: 401 });
    expect(failure.message).toBe("auth");
  });
});
