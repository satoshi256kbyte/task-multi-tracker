import * as fc from "fast-check";
import type { BurndownInput } from "../../src/core/burndown";
import type { PullRequestState, Task } from "../../src/core/types";

const msArb = (from: string, to: string) =>
  fc.integer({ min: Date.parse(from), max: Date.parse(to) });

export const dateArb = msArb("2000-01-01T00:00:00Z", "2040-12-31T00:00:00Z").map((ms) =>
  new Date(ms).toISOString().slice(0, 10),
);

/** 参照の形の文字列(docs/データ構造.md「タスクのつながり」) */
export const refArb: fc.Arbitrary<string> = fc.oneof(
  fc.nat(99).map((n) => `github:github.com/o/r#${String(n)}`),
  fc.nat(99).map((n) => `gitlab:gitlab.com/g/p!${String(n)}`),
  fc.nat(99).map((n) => `backlog-key:PROJ-${String(n)}`),
);

/** 開いている PR/MR の状態 */
export const reviewArb: fc.Arbitrary<PullRequestState> = fc.record({
  approval: fc.constantFrom("approved", "changes_requested", "none"),
  ci: fc.constantFrom("success", "failure", "running", null),
  conflict: fc.constantFrom(true, false, null),
});

/** 取得したばかりのタスク。`commentRefs` は空で、`review` は null(取得では読まない) */
export const taskArb: fc.Arbitrary<Task> = fc.record({
  id: fc.string({ minLength: 1, maxLength: 12 }),
  kind: fc.constantFrom("issue", "pull_request", "merge_request"),
  service: fc.constantFrom("backlog", "github", "gitlab"),
  title: fc.string({ maxLength: 20 }),
  status: fc.string({ maxLength: 10 }),
  closed: fc.boolean(),
  assignee: fc.option(fc.string({ maxLength: 10 }), { nil: null }),
  start: fc.option(dateArb, { nil: null }),
  due: fc.option(dateArb, { nil: null }),
  closedAt: fc.constant(null),
  url: fc.constant("https://example.com/x"),
  updatedAt: msArb("2020-01-01T00:00:00Z", "2030-01-01T00:00:00Z").map((ms) =>
    new Date(ms).toISOString(),
  ),
  refs: fc.array(refArb, { maxLength: 5 }),
  commentRefs: fc.constant([]),
  review: fc.constant(null),
});

/** id が重ならないタスクの配列 */
export const uniqueTasksArb = fc.uniqueArray(taskArb, {
  selector: (t) => t.id,
  maxLength: 30,
});

/** 期間が数十日になる日付(バーンダウンの入力用) */
export const nearDateArb = msArb("2026-01-01T00:00:00Z", "2026-03-31T00:00:00Z").map((ms) =>
  new Date(ms).toISOString().slice(0, 10),
);

/** バーンダウンの入力の1件。課題かどうかも、完了日の有無も散らす */
export const burndownInputArb: fc.Arbitrary<BurndownInput> = fc.record({
  kind: fc.constantFrom("issue", "issue", "issue", "pull_request", "merge_request"),
  closed: fc.boolean(),
  start: fc.option(fc.oneof(nearDateArb, dateArb), { nil: null }),
  due: fc.option(fc.oneof(nearDateArb, dateArb), { nil: null }),
  closedAt: fc.option(fc.oneof(nearDateArb, dateArb), { nil: null }),
  updatedAt: msArb("2025-12-01T00:00:00Z", "2026-05-01T00:00:00Z").map((ms) =>
    new Date(ms).toISOString(),
  ),
});
