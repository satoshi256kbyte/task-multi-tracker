import { describe, expect, it } from "vitest";
import { normalizePullStatus, normalizeTask, type RawTask } from "../../src/core/normalize";

describe("normalizePullStatus(FR-005)", () => {
  it.each([
    ["GitHub: merged_at がある", { state: "closed", merged: true, draft: false }, "merged", true],
    ["GraphQL: MERGED", { state: "MERGED", merged: false, draft: false }, "merged", true],
    ["GitLab: merged", { state: "merged", merged: false, draft: false }, "merged", true],
    [
      "マージ済みは下書きでも merged",
      { state: "closed", merged: true, draft: true },
      "merged",
      true,
    ],
    ["GitHub: 開いている下書き", { state: "open", merged: false, draft: true }, "draft", false],
    ["GraphQL: OPEN の下書き", { state: "OPEN", merged: false, draft: true }, "draft", false],
    ["GitLab: opened の下書き", { state: "opened", merged: false, draft: true }, "draft", false],
    ["GitHub: 開いている", { state: "open", merged: false, draft: false }, "open", false],
    ["GraphQL: OPEN", { state: "OPEN", merged: false, draft: false }, "open", false],
    ["GitLab: opened", { state: "opened", merged: false, draft: false }, "opened", false],
    ["GitHub: 閉じた", { state: "closed", merged: false, draft: false }, "closed", true],
    ["GraphQL: CLOSED", { state: "CLOSED", merged: false, draft: false }, "closed", true],
    ["閉じた下書きは closed", { state: "closed", merged: false, draft: true }, "closed", true],
    ["GraphQL: CLOSED の下書き", { state: "CLOSED", merged: false, draft: true }, "closed", true],
    ["GitLab: locked", { state: "locked", merged: false, draft: false }, "locked", false],
    ["GitLab: locked の下書き", { state: "locked", merged: false, draft: true }, "locked", false],
  ])("%s", (_name, input, status, closed) => {
    expect(normalizePullStatus(input)).toEqual({ status, closed });
  });

  it.each(["", "weird", "Reopened", "draft"])(
    "既知でない値 %j は「不明」になり、完了にしない",
    (state) => {
      expect(normalizePullStatus({ state, merged: false, draft: false })).toEqual({
        status: "不明",
        closed: false,
      });
    },
  );
});

describe("normalizeTask の closedAt(FR-006)", () => {
  const raw: RawTask = {
    id: "github:github.com/o/r#1",
    kind: "issue",
    service: "github",
    title: "t",
    status: "closed",
    closed: true,
    assignee: null,
    start: null,
    due: null,
    closedAt: "2026-12-10T23:30:00Z",
    url: "https://github.com/o/r/issues/1",
    updatedAt: "2026-12-11T00:00:00Z",
  };

  it("closed が true の課題だけ、日付の部分を取る", () => {
    expect(normalizeTask(raw)?.closedAt).toBe("2026-12-10");
  });

  it("closed が false の課題は null", () => {
    expect(normalizeTask({ ...raw, closed: false })?.closedAt).toBeNull();
  });

  it.each(["pull_request", "merge_request"] as const)("%s は null", (kind) => {
    expect(normalizeTask({ ...raw, kind })?.closedAt).toBeNull();
  });

  it.each([null, undefined, "2026-02-30", "", "12345", "あした"])(
    "有効でない値 %j は null",
    (closedAt) => {
      expect(normalizeTask({ ...raw, closedAt })?.closedAt).toBeNull();
    },
  );
});
