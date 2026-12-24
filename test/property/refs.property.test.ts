import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { extractRefs, isRef } from "../../src/core/refs";

const OWN = "github:github.com/org/repo#1";

// 参照になりうる断片を混ぜた文字列。ふつうの文字列だけでは、参照がほとんど出ない
const piece = fc.oneof(
  fc.string({ maxLength: 20 }),
  fc.integer({ min: 0, max: 99 }).map((n) => ` #${String(n)} `),
  fc.integer({ min: 0, max: 99 }).map((n) => ` PROJ-${String(n)} `),
  fc.integer({ min: 0, max: 99 }).map((n) => ` https://github.com/org/repo/pull/${String(n)} `),
  fc
    .integer({ min: 0, max: 99 })
    .map((n) => ` https://gitlab.com/g/p/-/merge_requests/${String(n)} `),
  fc.integer({ min: 0, max: 99 }).map((n) => ` https://x.backlog.com/view/AB-${String(n)} `),
);
const textArb = fc.array(piece, { maxLength: 200 }).map((parts) => parts.join(""));

test.prop([textArb])(
  "結果は id の形か backlog-key: の形だけで、50件以内、重複なし、自分を含まない",
  (text) => {
    const refs = extractRefs(text, OWN);
    expect(refs.length).toBeLessThanOrEqual(50);
    expect(new Set(refs).size).toBe(refs.length);
    expect(refs).not.toContain(OWN);
    for (const ref of refs) expect(isRef(ref)).toBe(true);
  },
);

test.prop([textArb, fc.string({ minLength: 1, maxLength: 50 })])(
  "10,000文字を超えても、先頭の10,000文字だけで決まる",
  (text, tail) => {
    const long = text.padEnd(10_000, " ") + tail;
    expect(extractRefs(long, OWN)).toEqual(extractRefs(long.slice(0, 10_000), OWN));
  },
);
