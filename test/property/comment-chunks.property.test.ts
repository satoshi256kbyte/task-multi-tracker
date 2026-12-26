import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { addCommentRefs } from "../../src/core/merge";
import type { Task } from "../../src/core/types";
import { refArb } from "../helpers/arbitraries";

// 読む順に並んだ、コメントの結果(タスクの id、そのコメントにあった参照)
const IDS = ["github:h/o/r#1", "github:h/o/r#2", "github:h/o/r#3"];
const readArb = fc.array(
  fc.record({
    id: fc.constantFrom(...IDS),
    refs: fc.array(refArb, { maxLength: 30 }),
  }),
  { maxLength: 40 },
);

function toMap(reads: readonly { id: string; refs: string[] }[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const read of reads) map.set(read.id, [...(map.get(read.id) ?? []), ...read.refs]);
  return map;
}

function base(): Task[] {
  return IDS.map((id) => ({
    id,
    kind: "issue",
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
    refs: [],
    commentRefs: [],
    review: null,
  }));
}

test.prop([readArb, fc.array(fc.nat(), { maxLength: 6 })])(
  "何回に分けて読んでも、commentRefs が1回で読んだときと同じ(FR-003、FR-005、SC-004)",
  (reads, cuts) => {
    const tasks = base();
    const once = addCommentRefs(tasks, toMap(reads));

    const points = [...new Set(cuts.map((c) => c % (reads.length + 1)))].sort((a, b) => a - b);
    let chunked = tasks;
    let from = 0;
    for (const point of [...points, reads.length]) {
      chunked = addCommentRefs(chunked, toMap(reads.slice(from, point)));
      from = point;
    }
    expect(chunked.map((t) => t.commentRefs)).toEqual(once.map((t) => t.commentRefs));
    for (const task of chunked) expect(task.commentRefs.length).toBeLessThanOrEqual(50);
  },
);

test.prop([readArb])("控えにないタスクの参照は足さない(R-06)", (reads) => {
  const known = base().slice(0, 1);
  const result = addCommentRefs(known, toMap(reads));
  expect(result.map((t) => t.id)).toEqual(known.map((t) => t.id));
});

test.prop([readArb])("同じ結果をもう一度足しても、変わらない", (reads) => {
  const once = addCommentRefs(base(), toMap(reads));
  expect(addCommentRefs(once, toMap(reads))).toEqual(once);
});
