import { describe, expect, it } from "vitest";
import type { TaskView } from "../../src/core/messages";
import { sortTasksByTags } from "../../src/core/sort";
import type { PullRequestState } from "../../src/core/types";

function view(id: string, over: Partial<TaskView> = {}): TaskView {
  return {
    id,
    kind: "pull_request",
    service: "github",
    title: id,
    status: "open",
    closed: false,
    start: null,
    due: null,
    closedAt: null,
    updatedAt: "2026-12-01T00:00:00Z",
    sourceKey: "github:github.com/o/r",
    sourceLabel: "o/r",
    assigneeName: null,
    assigneeTip: null,
    review: { approval: "none", ci: null, conflict: false },
    ...over,
  };
}

const review = (over: Partial<PullRequestState>): PullRequestState => ({
  approval: "none",
  ci: null,
  conflict: false,
  ...over,
});

describe("sortTasksByTags(FR-020)", () => {
  it("一番上の札の順位で並べる。競合、CI ✗、要修正、不明、CI …、未承認、下書き、承認済み、CI ✓", () => {
    const tasks = [
      view("approved", { review: review({ approval: "approved" }) }),
      view("conflict", { review: review({ conflict: true }) }),
      view("ci-ok", { review: review({ approval: "approved", ci: "success" }) }),
      view("unknown", { review: null }),
      view("unapproved"),
      view("changes", { review: review({ approval: "changes_requested" }) }),
      view("ci-fail", { review: review({ ci: "failure" }) }),
    ];
    expect(sortTasksByTags(tasks).map((t) => t.id)).toEqual([
      "conflict",
      "ci-fail",
      "changes",
      "unknown",
      "unapproved",
      "approved",
      "ci-ok",
    ]);
  });

  it("同じ順位の中は期限の順、期限も同じなら id の昇順。札のないものは最後", () => {
    const tasks = [
      view("b", { due: "2026-12-05" }),
      view("issue", { kind: "issue", review: null }),
      view("a", { due: "2026-12-05" }),
      view("early", { due: "2026-12-01" }),
      view("none"),
    ];
    expect(sortTasksByTags(tasks).map((t) => t.id)).toEqual(["early", "a", "b", "none", "issue"]);
  });

  it("元の配列は書き換えない", () => {
    const tasks = [view("b"), view("a")];
    sortTasksByTags(tasks);
    expect(tasks.map((t) => t.id)).toEqual(["b", "a"]);
  });
});
