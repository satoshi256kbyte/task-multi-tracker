import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import type { TaskView } from "../../src/core/messages";
import { ALL_TAGS, countTags, deriveTags, matchesTags, type Tag } from "../../src/core/tags";
import { toGithubReview } from "../../src/adapters/review-github";
import { toGitlabReview } from "../../src/adapters/review-gitlab";
import { reviewArb } from "../helpers/arbitraries";

const viewArb: fc.Arbitrary<TaskView> = fc.record({
  id: fc.string({ minLength: 1, maxLength: 8 }),
  kind: fc.constantFrom("issue", "pull_request", "merge_request"),
  service: fc.constantFrom("backlog", "github", "gitlab"),
  title: fc.string({ maxLength: 10 }),
  status: fc.constantFrom("open", "opened", "draft", "merged", "closed"),
  closed: fc.boolean(),
  start: fc.constant(null),
  due: fc.constant(null),
  closedAt: fc.constant(null),
  updatedAt: fc.constant("2026-12-01T00:00:00Z"),
  sourceKey: fc.constant("github:github.com/o/r"),
  sourceLabel: fc.constant("o/r"),
  assigneeName: fc.constant(null),
  assigneeTip: fc.constant(null),
  review: fc.option(reviewArb, { nil: null }),
});
const viewsArb = fc.array(viewArb, { maxLength: 20 });
const tagsArb = fc.subarray([...ALL_TAGS]).map((tags) => new Set<Tag>(tags));

test.prop([viewsArb, tagsArb])(
  "絞り込みは、選んだ札のどれかを持つ開いている PR/MR だけ。課題と完了したものを含まない",
  (tasks, selected) => {
    fc.pre(selected.size > 0);
    for (const task of tasks.filter((t) => matchesTags(t, selected))) {
      expect(task.kind).not.toBe("issue");
      expect(task.closed).toBe(false);
      expect(deriveTags(task).some((tag) => selected.has(tag))).toBe(true);
    }
  },
);

test.prop([viewsArb])("札の数は、見えている行のうち、その札を持つ行の数と合う", (tasks) => {
  const counts = countTags(tasks);
  for (const tag of ALL_TAGS) {
    expect(counts[tag]).toBe(tasks.filter((t) => deriveTags(t).includes(tag)).length);
  }
});

test.prop([viewArb])(
  "状態を読めなかった開いているものは、不明が1つだけで、承認、CI、競合の札がない",
  (task) => {
    fc.pre(task.kind !== "issue" && !task.closed);
    const tags = deriveTags({ ...task, review: null });
    expect(tags.filter((tag) => tag === "unknown")).toHaveLength(1);
    for (const tag of tags) expect(["draft", "unknown"]).toContain(tag);
  },
);

const githubCi = { success: "SUCCESS", failure: "FAILURE", running: "PENDING" } as const;
const gitlabCi = { success: "SUCCESS", failure: "FAILED", running: "RUNNING" } as const;

test.prop([reviewArb])("GitHub と GitLab の写しは、同じ入力の意味で同じ状態になる", (review) => {
  // GitLab の conflicts は真偽値だけ。計算中(null)の対応はない
  fc.pre(review.conflict !== null);
  const reviews =
    review.approval === "changes_requested"
      ? [{ state: "CHANGES_REQUESTED" }]
      : review.approval === "approved"
        ? [{ state: "APPROVED" }]
        : [];
  const github = toGithubReview({
    latestOpinionatedReviews: { nodes: reviews },
    commits: {
      nodes: [
        {
          commit: {
            statusCheckRollup: review.ci === null ? null : { state: githubCi[review.ci] },
          },
        },
      ],
    },
    mergeable: review.conflict ? "CONFLICTING" : "MERGEABLE",
  });
  const gitlab = toGitlabReview({
    reviewers: {
      nodes:
        review.approval === "changes_requested"
          ? [{ mergeRequestInteraction: { reviewState: "REQUESTED_CHANGES" } }]
          : [],
    },
    approvedBy: { nodes: review.approval === "approved" ? [{ id: "1" }] : [] },
    headPipeline: review.ci === null ? null : { status: gitlabCi[review.ci] },
    conflicts: review.conflict,
  });
  expect(github).toEqual(review);
  expect(gitlab).toEqual(review);
});
