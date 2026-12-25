import { describe, expect, it } from "vitest";
import { classifyRateLimit, exhaustedWaitMinutes, parseRemaining } from "../../src/core/rate-limit";

const NOW = Date.parse("2026-12-24T00:00:00Z");
const NOW_SEC = NOW / 1000;

describe("classifyRateLimit の判定(FR-002)", () => {
  it("429 は、3サービスとも上限", () => {
    for (const service of ["github", "gitlab", "backlog"] as const) {
      expect(classifyRateLimit(service, 429, {}, NOW).limited).toBe(true);
    }
  });

  it("403 で残りが 0 なら、3サービスとも上限", () => {
    expect(classifyRateLimit("github", 403, { "x-ratelimit-remaining": "0" }, NOW).limited).toBe(
      true,
    );
    expect(classifyRateLimit("gitlab", 403, { "ratelimit-remaining": "0" }, NOW).limited).toBe(
      true,
    );
    expect(classifyRateLimit("backlog", 403, { "x-ratelimit-remaining": "0" }, NOW).limited).toBe(
      true,
    );
  });

  it("403 で待つ秒数があるのは、GitHub だけ上限", () => {
    expect(classifyRateLimit("github", 403, { "retry-after": "60" }, NOW).limited).toBe(true);
    expect(classifyRateLimit("gitlab", 403, { "retry-after": "60" }, NOW).limited).toBe(false);
    expect(classifyRateLimit("backlog", 403, { "retry-after": "60" }, NOW).limited).toBe(false);
  });

  it("その他の 403 は上限ではない(残りがある、ヘッダーがない)", () => {
    expect(classifyRateLimit("github", 403, { "x-ratelimit-remaining": "10" }, NOW).limited).toBe(
      false,
    );
    expect(classifyRateLimit("gitlab", 403, {}, NOW)).toEqual({
      limited: false,
      waitMinutes: null,
    });
    expect(classifyRateLimit("backlog", 403, {}, NOW).limited).toBe(false);
  });

  it("上限でない状態の番号は、上限ではない", () => {
    expect(classifyRateLimit("github", 200, { "x-ratelimit-remaining": "0" }, NOW).limited).toBe(
      false,
    );
    expect(classifyRateLimit("github", 401, { "retry-after": "60" }, NOW).limited).toBe(false);
    expect(classifyRateLimit("github", 500, {}, NOW).limited).toBe(false);
  });

  it("GitLab は 429 の Retry-After を使い、403 の Retry-After は待つ時間にしない", () => {
    expect(classifyRateLimit("gitlab", 429, { "retry-after": "120" }, NOW).waitMinutes).toBe(2);
    expect(
      classifyRateLimit("gitlab", 403, { "ratelimit-remaining": "0", "retry-after": "120" }, NOW)
        .waitMinutes,
    ).toBeNull();
  });
});

describe("classifyRateLimit の待つ時間(FR-005)", () => {
  it("待つ秒数があれば、分に切り上げる", () => {
    expect(classifyRateLimit("github", 429, { "retry-after": "61" }, NOW).waitMinutes).toBe(2);
    expect(classifyRateLimit("github", 429, { "retry-after": "120" }, NOW).waitMinutes).toBe(2);
  });

  it("待つ秒数が 1 分未満なら 1 分にする", () => {
    expect(classifyRateLimit("github", 429, { "retry-after": "1" }, NOW).waitMinutes).toBe(1);
    expect(classifyRateLimit("github", 429, { "retry-after": "0" }, NOW).waitMinutes).toBe(1);
  });

  it("待つ秒数がなければ、戻る時刻と今の差を分に切り上げる", () => {
    const reset = String(NOW_SEC + 90);
    expect(classifyRateLimit("github", 429, { "x-ratelimit-reset": reset }, NOW).waitMinutes).toBe(
      2,
    );
    expect(classifyRateLimit("gitlab", 429, { "ratelimit-reset": reset }, NOW).waitMinutes).toBe(2);
    expect(
      classifyRateLimit("backlog", 429, { "x-ratelimit-reset": String(NOW_SEC + 10) }, NOW)
        .waitMinutes,
    ).toBe(1);
  });

  it("待つ秒数が戻る時刻より先に使われる", () => {
    const headers = { "retry-after": "60", "x-ratelimit-reset": String(NOW_SEC + 3600) };
    expect(classifyRateLimit("github", 429, headers, NOW).waitMinutes).toBe(1);
  });

  it("24時間ちょうどは出し、それより先は null", () => {
    expect(
      classifyRateLimit("github", 429, { "retry-after": String(1440 * 60) }, NOW).waitMinutes,
    ).toBe(1440);
    expect(
      classifyRateLimit("github", 429, { "retry-after": String(1440 * 60 + 1) }, NOW).waitMinutes,
    ).toBeNull();
    expect(
      classifyRateLimit("backlog", 429, { "x-ratelimit-reset": String(NOW_SEC + 90_000) }, NOW)
        .waitMinutes,
    ).toBeNull();
  });

  it("数でない値、負、過去の時刻は null", () => {
    expect(classifyRateLimit("github", 429, { "retry-after": "abc" }, NOW).waitMinutes).toBeNull();
    expect(classifyRateLimit("github", 429, { "retry-after": "-5" }, NOW).waitMinutes).toBeNull();
    expect(classifyRateLimit("github", 429, { "retry-after": "1.5" }, NOW).waitMinutes).toBeNull();
    expect(
      classifyRateLimit("github", 429, { "x-ratelimit-reset": String(NOW_SEC - 10) }, NOW)
        .waitMinutes,
    ).toBeNull();
    expect(
      classifyRateLimit("github", 429, { "x-ratelimit-reset": "soon" }, NOW).waitMinutes,
    ).toBeNull();
  });

  it("ヘッダーがなければ null", () => {
    expect(classifyRateLimit("backlog", 429, {}, NOW)).toEqual({
      limited: true,
      waitMinutes: null,
    });
  });
});

describe("parseRemaining", () => {
  it("0 以上の整数を読む。サービスごとのヘッダー名で", () => {
    expect(parseRemaining("github", { "x-ratelimit-remaining": "4998" })).toBe(4998);
    expect(parseRemaining("gitlab", { "ratelimit-remaining": "0" })).toBe(0);
    expect(parseRemaining("backlog", { "x-ratelimit-remaining": "17" })).toBe(17);
  });

  it("ヘッダーがなければ null。ほかのサービスの名前は読まない", () => {
    expect(parseRemaining("github", {})).toBeNull();
    expect(parseRemaining("gitlab", { "x-ratelimit-remaining": "5" })).toBeNull();
  });

  it.each(["abc", "-1", "1.5", "", " ", "1\n2", "12\n", "1e3", "9".repeat(40), "0x10"])(
    "%j は null",
    (value) => {
      expect(parseRemaining("github", { "x-ratelimit-remaining": value })).toBeNull();
    },
  );
});

describe("exhaustedWaitMinutes(残り 0 の成功の返事、FR-005)", () => {
  it("待つ秒数があればそれ、なければ戻る時刻との差を、分に切り上げる", () => {
    expect(exhaustedWaitMinutes("github", { "retry-after": "61" }, NOW)).toBe(2);
    expect(exhaustedWaitMinutes("github", { "x-ratelimit-reset": String(NOW_SEC + 90) }, NOW)).toBe(
      2,
    );
    expect(exhaustedWaitMinutes("gitlab", { "ratelimit-reset": String(NOW_SEC + 10) }, NOW)).toBe(
      1,
    );
    expect(
      exhaustedWaitMinutes("backlog", { "x-ratelimit-reset": String(NOW_SEC + 600) }, NOW),
    ).toBe(10);
  });

  it("GitLab の待つ秒数は、429 以外では読まない", () => {
    expect(exhaustedWaitMinutes("gitlab", { "retry-after": "60" }, NOW)).toBeNull();
    expect(
      exhaustedWaitMinutes(
        "gitlab",
        { "retry-after": "60", "ratelimit-reset": String(NOW_SEC + 300) },
        NOW,
      ),
    ).toBe(5);
  });

  it("読めない、過去、24時間より先は null", () => {
    expect(exhaustedWaitMinutes("github", {}, NOW)).toBeNull();
    expect(
      exhaustedWaitMinutes("github", { "x-ratelimit-reset": String(NOW_SEC - 1) }, NOW),
    ).toBeNull();
    expect(exhaustedWaitMinutes("github", { "x-ratelimit-reset": "soon" }, NOW)).toBeNull();
    expect(
      exhaustedWaitMinutes("github", { "x-ratelimit-reset": String(NOW_SEC + 90_000) }, NOW),
    ).toBeNull();
  });
});
