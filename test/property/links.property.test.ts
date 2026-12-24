import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { buildLinks } from "../../src/core/links";
import type { Task } from "../../src/core/types";

type T = Pick<Task, "id" | "kind" | "refs" | "commentRefs">;

const ids = Array.from({ length: 8 }, (_, i) => `github:h/o/r#${String(i + 1)}`);
const kind = fc.constantFrom("issue", "pull_request", "merge_request") as fc.Arbitrary<T["kind"]>;
const refs = fc.array(fc.constantFrom(...ids), { maxLength: 4 });

const tasks = fc
  .tuple(...ids.map(() => fc.tuple(kind, refs, refs)))
  .map((rows): T[] =>
    rows.map(([k, r, c], i) => ({ id: ids[i] ?? "", kind: k, refs: r, commentRefs: c })),
  );

test.prop([tasks, fc.integer()])("順番を入れ替えても、つながりは変わらない", (all, seed) => {
  const shuffled = [...all].sort((a, b) => ((a.id.length + seed) % 3) - ((b.id.length + seed) % 3));
  const reversed = [...all].reverse();
  expect(buildLinks(shuffled)).toEqual(buildLinks(all));
  expect(buildLinks(reversed)).toEqual(buildLinks(all));
});

test.prop([tasks])(
  "枝の数はつながった課題の数と同じで、課題どうしと PR どうしでは枝ができない",
  (all) => {
    const byId = new Map(all.map((t) => [t.id, t]));
    const links = buildLinks(all);
    for (const link of links) {
      expect(byId.get(link.issueId)?.kind).toBe("issue");
      expect(byId.get(link.branchId)?.kind).not.toBe("issue");
    }
    const perBranch = new Map<string, Set<string>>();
    for (const link of links) {
      perBranch.set(link.branchId, (perBranch.get(link.branchId) ?? new Set()).add(link.issueId));
    }
    for (const [branchId, issues] of perBranch) {
      const branch = byId.get(branchId);
      const expected = all.filter(
        (t) =>
          t.kind === "issue" &&
          (branch?.refs.includes(t.id) === true ||
            branch?.commentRefs.includes(t.id) === true ||
            t.refs.includes(branchId) ||
            t.commentRefs.includes(branchId)),
      );
      expect(issues.size).toBe(expected.length);
      expect(links.filter((l) => l.branchId === branchId)).toHaveLength(expected.length);
    }
  },
);
