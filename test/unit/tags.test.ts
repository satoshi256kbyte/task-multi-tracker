import { describe, expect, it } from "vitest";
import type { TaskView } from "../../src/core/messages";
import {
  countTags,
  deriveTags,
  matchesTags,
  tagRank,
  topRank,
  branchTags,
  type Tag,
} from "../../src/core/tags";
import type { PullRequestState } from "../../src/core/types";

function view(over: Partial<TaskView> = {}): TaskView {
  return {
    id: "github:github.com/o/r#1",
    kind: "pull_request",
    service: "github",
    title: "題名",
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
    review: null,
    ...over,
  };
}

function review(over: Partial<PullRequestState> = {}): PullRequestState {
  return { approval: "none", ci: null, conflict: false, ...over };
}

describe("deriveTags(data-model.md の決め方)", () => {
  it("課題と完了したものは空", () => {
    expect(deriveTags(view({ kind: "issue", review: review() }))).toEqual([]);
    expect(deriveTags(view({ closed: true, status: "merged", review: review() }))).toEqual([]);
  });

  it("承認の3値", () => {
    expect(deriveTags(view({ review: review({ approval: "approved" }) }))).toEqual(["approved"]);
    expect(deriveTags(view({ review: review({ approval: "changes_requested" }) }))).toEqual([
      "changes_requested",
    ]);
    expect(deriveTags(view({ review: review({ approval: "none" }) }))).toEqual(["unapproved"]);
  });

  it("CI の3値と CI なし", () => {
    const ci = (value: PullRequestState["ci"]) =>
      deriveTags(view({ review: review({ ci: value }) }));
    expect(ci("success")).toEqual(["unapproved", "ci_success"]);
    expect(ci("failure")).toEqual(["unapproved", "ci_failure"]);
    expect(ci("running")).toEqual(["unapproved", "ci_running"]);
    expect(ci(null)).toEqual(["unapproved"]);
  });

  it("競合は true だけ。false と null は札なし", () => {
    const conflict = (value: boolean | null) =>
      deriveTags(view({ review: review({ conflict: value }) }));
    expect(conflict(true)).toEqual(["unapproved", "conflict"]);
    expect(conflict(false)).toEqual(["unapproved"]);
    expect(conflict(null)).toEqual(["unapproved"]);
  });

  it("並びは下書き、承認、CI、競合", () => {
    const task = view({
      status: "draft",
      review: review({ approval: "approved", ci: "failure", conflict: true }),
    });
    expect(deriveTags(task)).toEqual(["draft", "approved", "ci_failure", "conflict"]);
  });

  it("review が null なら unknown だけ。下書きなら draft も", () => {
    expect(deriveTags(view({ review: null }))).toEqual(["unknown"]);
    expect(deriveTags(view({ status: "draft", review: null }))).toEqual(["draft", "unknown"]);
  });
});

describe("tagRank と topRank", () => {
  it("順位は docs/画面構成.md の順", () => {
    const order: Tag[] = [
      "conflict",
      "ci_failure",
      "changes_requested",
      "unknown",
      "ci_running",
      "unapproved",
      "draft",
      "approved",
      "ci_success",
    ];
    expect(order.map(tagRank)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("持つ札の最小。札がなければ無限大", () => {
    expect(topRank(view({ review: review({ approval: "approved", ci: "failure" }) }))).toBe(1);
    expect(topRank(view({ kind: "issue" }))).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("matchesTags と countTags", () => {
  it("選んでいなければ true。選べば、どれかを持つものだけ true", () => {
    const task = view({ review: review({ approval: "approved" }) });
    expect(matchesTags(task, new Set())).toBe(true);
    expect(matchesTags(task, new Set<Tag>(["approved", "conflict"]))).toBe(true);
    expect(matchesTags(task, new Set<Tag>(["conflict"]))).toBe(false);
    expect(matchesTags(view({ kind: "issue" }), new Set<Tag>(["approved"]))).toBe(false);
  });

  it("9項目すべてを、0 件も含めて数える", () => {
    const counts = countTags([view({ review: review({ approval: "approved", ci: "success" }) })]);
    expect(Object.keys(counts)).toHaveLength(9);
    expect(counts.approved).toBe(1);
    expect(counts.ci_success).toBe(1);
    expect(counts.conflict).toBe(0);
  });
});

describe("branchTags(ガントの枝の行は札を2つまで)", () => {
  it("札の順の上から2つを出し、残りの数を返す", () => {
    const task = view({
      status: "draft",
      review: review({ approval: "changes_requested", ci: "failure", conflict: true }),
    });
    expect(branchTags(task)).toEqual({ shown: ["conflict", "ci_failure"], hidden: 2 });
  });

  it("2つ以下なら全部を出し、残りは0", () => {
    expect(branchTags(view({ review: review({ approval: "approved" }) }))).toEqual({
      shown: ["approved"],
      hidden: 0,
    });
    expect(branchTags(view({ review: null }))).toEqual({ shown: ["unknown"], hidden: 0 });
  });

  it("課題と完了したものは札がない", () => {
    expect(branchTags(view({ kind: "issue" }))).toEqual({ shown: [], hidden: 0 });
    expect(branchTags(view({ closed: true }))).toEqual({ shown: [], hidden: 0 });
  });
});
