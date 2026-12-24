import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { buildAssigneeIndex, listPeople, normalizeKey, resolve } from "../../src/core/assignee";
import type { Member } from "../../src/core/assignee";

const memberArb: fc.Arbitrary<Member> = fc.record({
  name: fc.string({ minLength: 1, maxLength: 8 }),
  accounts: fc.array(fc.string({ minLength: 1, maxLength: 8 }), { minLength: 1, maxLength: 3 }),
});
const entryArb = fc.record({
  assignee: fc.option(fc.string({ maxLength: 10 }), { nil: null }),
  service: fc.constantFrom("backlog", "github", "gitlab" as const),
});

test.prop([
  fc.array(entryArb, { maxLength: 20 }),
  fc.array(memberArb, { maxLength: 5 }),
  fc.array(fc.integer(), { minLength: 1, maxLength: 20 }),
])("課題の順番を入れ替えても、resolve の結果は同じ", (entries, members, keys) => {
  const shuffled = entries
    .map((entry, i) => ({ entry, key: keys[i % keys.length] ?? 0 }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.entry);
  const a = buildAssigneeIndex(entries, members);
  const b = buildAssigneeIndex(shuffled, members);
  for (const { assignee } of entries) {
    expect(resolve(b, assignee)).toEqual(resolve(a, assignee));
  }
});

test.prop([fc.array(entryArb, { maxLength: 20 }), fc.array(memberArb, { maxLength: 5 })])(
  "そろえた文字列が空の表記は、他のどの表記とも組にならない",
  (entries, members) => {
    const index = buildAssigneeIndex(entries, members);
    for (const [key, group] of index.groups) {
      expect(key).not.toBe("");
      for (const spelling of group.spellings) expect(normalizeKey(spelling)).toBe(key);
    }
    for (const { assignee } of entries) {
      if (assignee !== null && normalizeKey(assignee) === "") {
        expect(resolve(index, assignee)).toEqual({ name: clipForTest(assignee), tip: null });
      }
    }
  },
);

test.prop([
  fc.array(entryArb, { maxLength: 20 }),
  fc.array(fc.integer(), { minLength: 1, maxLength: 20 }),
])("自動の組の表示名と並びは、課題の順番で変わらない", (entries, keys) => {
  const shuffled = entries
    .map((entry, i) => ({ entry, key: keys[i % keys.length] ?? 0 }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.entry);
  expect(listPeople(buildAssigneeIndex(shuffled, []))).toEqual(
    listPeople(buildAssigneeIndex(entries, [])),
  );
});

function clipForTest(text: string): string {
  const points = Array.from(text);
  return points.length > 100 ? `${points.slice(0, 100).join("")}…` : text;
}
