import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { collectPages, PAGE_LIMIT, type CollectedPages } from "../../src/adapters/http";

/** total 件を perPage 件ずつ返す、偽のページ送り */
function fakePages(total: number, perPage: number) {
  let calls = 0;
  const fetchPage = (position: string | null) => {
    calls += 1;
    const offset = position === null ? 0 : Number(position);
    const count = Math.max(0, Math.min(perPage, total - offset));
    const items = Array.from({ length: count }, (_, i) => offset + i);
    const nextOffset = offset + count;
    return Promise.resolve({ items, next: nextOffset < total ? String(nextOffset) : null });
  };
  return { fetchPage, calls: () => calls };
}

test.prop([fc.integer({ min: 0, max: 5000 }), fc.integer({ min: 1, max: 200 })])(
  "どんな件数でも、呼び出しはページの上限を超えない",
  async (total, perPage) => {
    const pages = fakePages(total, perPage);
    const result = await collectPages(pages.fetchPage, null);
    expect(pages.calls()).toBeLessThanOrEqual(PAGE_LIMIT);
    expect(result.pages).toBe(pages.calls());
    expect(result.items.length).toBe(Math.min(total, PAGE_LIMIT * perPage));
    expect(result.complete).toBe(total <= PAGE_LIMIT * perPage);
    expect(result.next === null).toBe(result.complete);
  },
);

test.prop([
  fc.integer({ min: 0, max: 5000 }),
  fc.integer({ min: 1, max: 200 }),
  fc.integer({ min: 1, max: 40 }),
])("上限を小さくしても、その上限を超えない", async (total, perPage, limit) => {
  const pages = fakePages(total, perPage);
  await collectPages(pages.fetchPage, null, limit);
  expect(pages.calls()).toBeLessThanOrEqual(limit);
});

test.prop([fc.integer({ min: 1, max: 3000 })])(
  "止まった位置から続けて、何回かに分けて取ると、1回の取得と同じ件数になる",
  async (total) => {
    const perPage = 100;
    const pages = fakePages(total, perPage);
    const all: number[] = [];
    let position: string | null = null;
    let rounds = 0;
    do {
      const result: CollectedPages<number> = await collectPages(pages.fetchPage, position, 3);
      all.push(...result.items);
      position = result.next;
      rounds += 1;
    } while (position !== null && rounds < 100);
    expect(all).toEqual(Array.from({ length: total }, (_, i) => i));
  },
);
