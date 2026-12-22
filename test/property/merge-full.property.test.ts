import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { mergeFull } from "../../src/core/merge";
import type { Task } from "../../src/core/types";
import { taskArb, uniqueTasksArb } from "../helpers/arbitraries";

const idSet = (tasks: readonly { id: string }[]): Set<string> => new Set(tasks.map((t) => t.id));

test.prop([
  uniqueTasksArb,
  uniqueTasksArb,
  fc.array(fc.string({ maxLength: 12 }), { maxLength: 10 }),
])(
  "最後まで届いたら、結果は seenIds と取れた分の id の集まりと同じになる",
  (old, fetched, seen) => {
    const result = mergeFull(old, fetched, seen, true);
    const wanted = new Set([...seen, ...fetched.map((t) => t.id)]);
    const expected = new Set([...old, ...fetched].map((t) => t.id).filter((id) => wanted.has(id)));
    expect(idSet(result.tasks)).toEqual(expected);
    for (const task of fetched) expect(result.tasks.find((t) => t.id === task.id)).toEqual(task);
    expect(result.seenIds).toEqual([]);
  },
);

test.prop([
  uniqueTasksArb,
  uniqueTasksArb,
  fc.array(fc.string({ maxLength: 12 }), { maxLength: 10 }),
])("途中なら、old の id は外れず、取れた id が seenIds に足される", (old, fetched, seen) => {
  const result = mergeFull(old, fetched, seen, false);
  const ids = idSet(result.tasks);
  for (const task of [...old, ...fetched]) expect(ids.has(task.id)).toBe(true);
  for (const id of [...seen, ...fetched.map((t) => t.id)]) {
    expect(result.seenIds).toContain(id);
  }
  expect(new Set(result.seenIds).size).toBe(result.seenIds.length);
});

test.prop([
  uniqueTasksArb,
  fc.uniqueArray(taskArb, { selector: (t) => t.id, maxLength: 24 }),
  fc.array(fc.integer({ min: 0, max: 24 }), { maxLength: 4 }),
])("どこで止まっても、何回かに分けて取れば1回で取ったときと同じ", (old, all, cuts) => {
  // 1回で取る
  const once = mergeFull(old, all, [], true);
  // 切れ目で分け、途中の回は finished=false、最後の回だけ true
  const points = [...new Set(cuts.map((c) => Math.min(c, all.length)))].sort((a, b) => a - b);
  const chunks: Task[][] = [];
  let from = 0;
  for (const point of [...points, all.length]) {
    chunks.push(all.slice(from, point));
    from = point;
  }
  let tasks: Task[] = [...old];
  let seen: string[] = [];
  chunks.forEach((chunk, index) => {
    const step = mergeFull(tasks, chunk, seen, index === chunks.length - 1);
    tasks = step.tasks;
    seen = step.seenIds;
  });
  const byId = (list: Task[]): Task[] => [...list].sort((a, b) => a.id.localeCompare(b.id));
  expect(byId(tasks)).toEqual(byId(once.tasks));
});
