import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { normalizeTask, toDate, type RawTask } from "../../src/core/normalize";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

test.prop([fc.string()])("どんな文字列でも、日付は YYYY-MM-DD か null", (text) => {
  const result = toDate(text);
  expect(result === null || DATE.test(result)).toBe(true);
});

test.prop([
  fc.date({ min: new Date("1990-01-01"), max: new Date("2090-01-01"), noInvalidDate: true }),
])("ISO 8601 の日時は、元の値の日付の部分をそのまま使う", (date) => {
  const iso = date.toISOString();
  expect(toDate(iso)).toBe(iso.slice(0, 10));
});

const rawArb = fc.record({
  id: fc.string({ minLength: 1 }),
  kind: fc.constantFrom("issue" as const, "pull_request" as const, "merge_request" as const),
  service: fc.constantFrom("backlog" as const, "github" as const, "gitlab" as const),
  title: fc.string(),
  status: fc.string(),
  closed: fc.boolean(),
  assignee: fc.option(fc.string(), { nil: null }),
  start: fc.option(fc.string(), { nil: null }),
  due: fc.option(fc.string(), { nil: null }),
  url: fc.string(),
  updatedAt: fc.string(),
});

test.prop([rawArb])("url が https:// で始まらなければ Task にしない。日付はそろう", (raw) => {
  const task = normalizeTask(raw);
  if (!raw.url.startsWith("https://")) {
    expect(task).toBeNull();
    return;
  }
  expect(task).not.toBeNull();
  for (const value of [task?.start, task?.due]) {
    expect(value === null || (value !== undefined && DATE.test(value))).toBe(true);
  }
  if (raw.kind !== "issue") {
    expect(task?.start).toBeNull();
    expect(task?.due).toBeNull();
  }
});

test.prop([rawArb, fc.option(fc.string(), { nil: undefined })])(
  "どんな文字列の closedAt でも、結果は YYYY-MM-DD か null。closed が false なら必ず null",
  (raw, closedAt) => {
    const task = normalizeTask({ ...raw, url: "https://example.com/x", closedAt });
    const value = task?.closedAt;
    expect(value === null || (value !== undefined && DATE.test(value))).toBe(true);
    if (!raw.closed) expect(value).toBeNull();
  },
);

describe("toDate と normalizeTask の例", () => {
  const base: RawTask = {
    id: "x",
    kind: "issue",
    service: "github",
    title: "t",
    status: "open",
    closed: false,
    assignee: null,
    start: null,
    due: null,
    url: "https://example.com/1",
    updatedAt: "2026-12-01T00:00:00Z",
  };
  const withEmpty = { refs: [], commentRefs: [], review: null, closedAt: null };

  it.each([
    ["2026-12-20", "2026-12-20"],
    ["2026-12-20T15:00:00+09:00", "2026-12-20"],
    ["2026-02-30", null],
    ["2026-13-01", null],
    ["20261220", null],
    ["", null],
  ])("%s は %s", (input, expected) => {
    expect(toDate(input)).toBe(expected);
  });

  it("null と undefined は null", () => {
    expect(toDate(null)).toBeNull();
    expect(toDate(undefined)).toBeNull();
  });

  it("http:// の url は Task にしない", () => {
    expect(normalizeTask({ ...base, url: "http://example.com/1" })).toBeNull();
  });

  it("日付を YYYY-MM-DD にそろえ、ほかの値はそのまま返す", () => {
    expect(
      normalizeTask({ ...base, start: "2026-12-01T00:00:00Z", due: "2026-12-20T09:00:00+09:00" }),
    ).toEqual({ ...base, ...withEmpty, start: "2026-12-01", due: "2026-12-20" });
  });
});
