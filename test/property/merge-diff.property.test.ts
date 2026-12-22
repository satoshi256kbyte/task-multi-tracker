import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { mergeDiff } from "../../src/core/merge";
import { taskArb, uniqueTasksArb } from "../helpers/arbitraries";

const ids = (tasks: readonly { id: string }[]): string[] => tasks.map((t) => t.id);

test.prop([uniqueTasksArb, uniqueTasksArb])(
  "old と fetched の id がすべて入り、同じ id は fetched が勝つ",
  (old, fetched) => {
    const merged = mergeDiff(old, fetched);
    const mergedIds = new Set(ids(merged));
    for (const id of [...ids(old), ...ids(fetched)]) expect(mergedIds.has(id)).toBe(true);
    for (const task of fetched) expect(merged.find((m) => m.id === task.id)).toEqual(task);
    for (const task of old) {
      if (!fetched.some((f) => f.id === task.id)) {
        expect(merged.find((m) => m.id === task.id)).toEqual(task);
      }
    }
  },
);

test.prop([uniqueTasksArb, uniqueTasksArb])(
  "同じ fetched を2回統合しても、1回と同じ結果になる",
  (old, fetched) => {
    const once = mergeDiff(old, fetched);
    expect(mergeDiff(once, fetched)).toEqual(once);
  },
);

test.prop([fc.array(taskArb, { maxLength: 30 }), fc.array(taskArb, { maxLength: 30 })])(
  "結果の id に重なりがない。fetched の中で id が重なれば updatedAt が新しい方を使う",
  (old, fetched) => {
    const merged = mergeDiff(old, fetched);
    expect(new Set(ids(merged)).size).toBe(merged.length);
    for (const task of merged) {
      const same = fetched.filter((f) => f.id === task.id);
      if (same.length > 0) {
        const newest = Math.max(...same.map((f) => Date.parse(f.updatedAt)));
        expect(Date.parse(task.updatedAt)).toBe(newest);
      }
    }
  },
);
