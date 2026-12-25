import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { classifyRateLimit, parseRemaining } from "../../src/core/rate-limit";
import type { Service } from "../../src/core/types";

const service = fc.constantFrom<Service>("backlog", "github", "gitlab");
const headerName = fc.constantFrom(
  "x-ratelimit-remaining",
  "x-ratelimit-reset",
  "ratelimit-remaining",
  "ratelimit-reset",
  "retry-after",
);
const headers = fc.dictionary(headerName, fc.oneof(fc.string(), fc.integer().map(String)));
const status = fc.constantFrom(200, 401, 403, 404, 429, 500);
const now = fc.integer({ min: 0, max: 4_000_000_000_000 });

test.prop([service, status, headers, now])(
  "どんなヘッダーの値でも、limited は真偽、waitMinutes は null か 1〜1,440 の整数",
  (s, st, h, n) => {
    const result = classifyRateLimit(s, st, h, n);
    expect(typeof result.limited).toBe("boolean");
    if (result.waitMinutes !== null) {
      expect(Number.isInteger(result.waitMinutes)).toBe(true);
      expect(result.waitMinutes).toBeGreaterThanOrEqual(1);
      expect(result.waitMinutes).toBeLessThanOrEqual(1440);
    }
    if (!result.limited) expect(result.waitMinutes).toBeNull();
  },
);

test.prop([service, headers])("parseRemaining は、0 以上の整数か null", (s, h) => {
  const value = parseRemaining(s, h);
  if (value !== null) {
    expect(Number.isInteger(value)).toBe(true);
    expect(value).toBeGreaterThanOrEqual(0);
  }
});

test.prop([service, fc.string()])("数字だけの文字列でなければ、残りは null", (s, text) => {
  const value = parseRemaining(s, { "x-ratelimit-remaining": text, "ratelimit-remaining": text });
  if (!/^\d{1,15}$/.test(text)) expect(value).toBeNull();
});

test.prop([
  service,
  fc.integer({ min: 200, max: 599 }).filter((n) => n !== 403 && n !== 429),
  headers,
  now,
])("429 と 403 のほかは、上限にならない", (s, st, h, n) => {
  expect(classifyRateLimit(s, st, h, n).limited).toBe(false);
});
