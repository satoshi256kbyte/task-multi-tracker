import * as fc from "fast-check";
import type { Task } from "../../src/core/types";

const msArb = (from: string, to: string) =>
  fc.integer({ min: Date.parse(from), max: Date.parse(to) });

export const dateArb = msArb("2000-01-01T00:00:00Z", "2040-12-31T00:00:00Z").map((ms) =>
  new Date(ms).toISOString().slice(0, 10),
);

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
  url: fc.constant("https://example.com/x"),
  updatedAt: msArb("2020-01-01T00:00:00Z", "2030-01-01T00:00:00Z").map((ms) =>
    new Date(ms).toISOString(),
  ),
});

/** id が重ならないタスクの配列 */
export const uniqueTasksArb = fc.uniqueArray(taskArb, {
  selector: (t) => t.id,
  maxLength: 30,
});
