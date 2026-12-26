import { describe, expect, it } from "vitest";
import { parseWebviewMessage, reviewFailedNote } from "../../src/core/messages";
import type { CacheFile, Task } from "../../src/core/types";
import { buildState } from "../../src/core/view-state";

describe("parseWebviewMessage", () => {
  it("知っている種類を受け取る", () => {
    expect(parseWebviewMessage({ type: "ready" })).toEqual({ type: "ready" });
    expect(parseWebviewMessage({ type: "refresh" })).toEqual({ type: "refresh" });
    expect(parseWebviewMessage({ type: "openTask", id: "github:x#1" })).toEqual({
      type: "openTask",
      id: "github:x#1",
    });
  });

  it("知らない種類と形の違うメッセージは捨てる", () => {
    for (const value of [
      null,
      "ready",
      42,
      [],
      {},
      { type: "unknown" },
      { type: "openTask" },
      { type: "openTask", id: 3 },
    ]) {
      expect(parseWebviewMessage(value)).toBeNull();
    }
  });

  it("余計な項目(url など)は持ち越さない", () => {
    expect(parseWebviewMessage({ type: "openTask", id: "a", url: "https://evil" })).toEqual({
      type: "openTask",
      id: "a",
    });
  });
});

describe("buildState の links", () => {
  const task = (id: string, kind: Task["kind"], refs: string[]): Task => ({
    id,
    kind,
    service: "github",
    title: id,
    status: "open",
    closed: false,
    assignee: null,
    start: null,
    due: null,
    url: "https://example.com/x",
    closedAt: null,
    updatedAt: "2026-12-01T00:00:00Z",
    refs,
    commentRefs: [],
    review: null,
  });
  const cache: CacheFile = {
    version: 5,
    sources: {
      "github:github.com/o/r": {
        fetchedAt: "2026-12-01T00:00:00Z",
        complete: true,
        tasks: [
          task("github:github.com/o/r#1", "issue", []),
          task("github:github.com/o/r#2", "pull_request", ["github:github.com/o/r#1"]),
        ],
        commentsSince: null,
        refetch: null,
      },
    },
  };
  const sources = [{ key: "github:github.com/o/r", service: "github" as const, label: "o/r" }];

  it("state は links を持ち、refs と commentRefs は持たない", () => {
    const state = buildState("案件", { kind: "project" }, sources, cache, false);
    expect(state.links).toEqual([
      { issueId: "github:github.com/o/r#1", branchId: "github:github.com/o/r#2", strength: "body" },
    ]);
    const json = JSON.stringify(state);
    expect(json).not.toContain('"refs"');
    expect(json).not.toContain('"commentRefs"');
  });
});

describe("reviewFailedNote(FR-012)", () => {
  it("取得元の表示名だけで、状態を読めていない文を作る", () => {
    expect(reviewFailedNote("org/app")).toBe(
      "org/app: 一部の PR と MR の状態を読めていません(「不明」と出ています)。もう一度更新を押してください",
    );
  });
});
