import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import type { TaskView } from "../../src/core/messages";
import { sortTasks, sortTasksByTags } from "../../src/core/sort";
import { deriveTags, tagRank, topRank } from "../../src/core/tags";
import { reviewArb, uniqueTasksArb } from "../helpers/arbitraries";

test.prop([uniqueTasksArb, fc.array(fc.integer(), { minLength: 1, maxLength: 30 })])(
  "入力の順番を入れ替えても、結果の順番は同じ",
  (tasks, keys) => {
    const shuffled = tasks
      .map((task, i) => ({ task, key: keys[i % keys.length] ?? 0 }))
      .sort((a, b) => a.key - b.key)
      .map((x) => x.task);
    expect(sortTasks(shuffled)).toEqual(sortTasks(tasks));
  },
);

test.prop([uniqueTasksArb])("完了していないタスクは、必ず完了したタスクより前", (tasks) => {
  const sorted = sortTasks(tasks);
  const firstClosed = sorted.findIndex((t) => t.closed);
  if (firstClosed >= 0) {
    expect(sorted.slice(firstClosed).every((t) => t.closed)).toBe(true);
  }
});

test.prop([uniqueTasksArb])(
  "同じ完了の状態の中では、期限が近い順で、期限がないものは最後",
  (tasks) => {
    const sorted = sortTasks(tasks);
    for (const closed of [false, true]) {
      const group = sorted.filter((t) => t.closed === closed);
      const dues = group.map((t) => t.due);
      const firstNull = dues.indexOf(null);
      const dated = firstNull === -1 ? dues : dues.slice(0, firstNull);
      expect(dues.slice(dated.length).every((d) => d === null)).toBe(true);
      expect([...dated].sort()).toEqual(dated);
    }
  },
);

test.prop([uniqueTasksArb])("並べ替えで、タスクは増えも減りもしない", (tasks) => {
  expect(sortTasks(tasks)).toHaveLength(tasks.length);
  expect(new Set(sortTasks(tasks).map((t) => t.id))).toEqual(new Set(tasks.map((t) => t.id)));
});

const mixedArb = uniqueTasksArb.chain((tasks) =>
  fc
    .array(fc.constantFrom("open", "draft", "opened", "closed", "merged", "不明"), {
      minLength: tasks.length,
      maxLength: tasks.length,
    })
    .map((statuses) =>
      tasks.map((t, i) => ({ ...t, status: statuses[i] ?? "open", closed: false })),
    ),
);

test.prop([mixedArb])(
  "3種類を混ぜても、完了、閉じた、マージ済みは、期限の有無にかかわらず未完了より後ろ(FR-009)",
  (tasks) => {
    const done = (t: { status: string }) => t.status === "closed" || t.status === "merged";
    const sorted = sortTasks(tasks);
    const firstDone = sorted.findIndex(done);
    if (firstDone >= 0) {
      expect(sorted.slice(firstDone).every(done)).toBe(true);
    }
  },
);

const viewsArb = uniqueTasksArb.chain((tasks) =>
  fc
    .array(fc.option(reviewArb, { nil: null }), {
      minLength: tasks.length,
      maxLength: tasks.length,
    })
    .map((reviews) =>
      tasks.map((t, i): TaskView => ({
        ...t,
        sourceKey: "s",
        sourceLabel: "s",
        assigneeName: null,
        assigneeTip: null,
        review: reviews[i] ?? null,
      })),
    ),
);

test.prop([viewsArb])("札の順の結果は、一番上の札の順位の昇順で、札なしは最後", (views) => {
  const sorted = sortTasksByTags(views);
  expect(sorted).toHaveLength(views.length);
  const ranks = sorted.map((t) => topRank(t));
  expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  for (const task of sorted) {
    const tags = deriveTags(task);
    expect(topRank(task)).toBe(tags.length === 0 ? Infinity : Math.min(...tags.map(tagRank)));
  }
});

test.prop([viewsArb, fc.array(fc.integer(), { minLength: 1, maxLength: 30 })])(
  "札の順は、入力の順番に左右されない(同じ順位と期限は id で決まる)",
  (views, keys) => {
    const shuffled = views
      .map((task, i) => ({ task, key: keys[i % keys.length] ?? 0 }))
      .sort((a, b) => a.key - b.key)
      .map((x) => x.task);
    expect(sortTasksByTags(shuffled)).toEqual(sortTasksByTags(views));
  },
);
