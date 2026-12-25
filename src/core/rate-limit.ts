// 上限の判定と待つ時間の計算。通信に依存しない純粋な関数(FR-001、FR-002、FR-005、FR-009、FR-010、research R-02)。
import type { Service } from "./types";

/** 小文字の名前のヘッダー辞書 */
export type HeaderMap = Readonly<Record<string, string>>;

export interface RateLimitVerdict {
  limited: boolean;
  /** 1〜1,440 の整数。伝えないときは null */
  waitMinutes: number | null;
}

const MAX_WAIT_MINUTES = 1440;
/** 数字だけで 15 桁まで。長い文字列、改行を含むもの、符号、小数、指数は読まない */
const DIGITS = /^\d{1,15}$/;

const HEADER_NAMES: Record<
  Service,
  { remaining: string; reset: string; retryAfter: string | null }
> = {
  github: {
    remaining: "x-ratelimit-remaining",
    reset: "x-ratelimit-reset",
    retryAfter: "retry-after",
  },
  gitlab: { remaining: "ratelimit-remaining", reset: "ratelimit-reset", retryAfter: "retry-after" },
  backlog: { remaining: "x-ratelimit-remaining", reset: "x-ratelimit-reset", retryAfter: null },
};

function readInteger(headers: HeaderMap, name: string | null): number | null {
  if (name === null) return null;
  const value = headers[name];
  return value !== undefined && DIGITS.test(value) ? Number(value) : null;
}

/** 残りの数。0 以上の整数か null */
export function parseRemaining(service: Service, headers: HeaderMap): number | null {
  return readInteger(headers, HEADER_NAMES[service].remaining);
}

function toMinutes(seconds: number): number | null {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return minutes <= MAX_WAIT_MINUTES ? minutes : null;
}

function waitFor(service: Service, status: number, headers: HeaderMap, now: number): number | null {
  const names = HEADER_NAMES[service];
  // GitLab の Retry-After は 429 のときだけ読む(docs/外部API.md)
  const retryName = service === "gitlab" && status !== 429 ? null : names.retryAfter;
  const retry = readInteger(headers, retryName);
  if (retry !== null) return toMinutes(retry);
  const reset = readInteger(headers, names.reset);
  if (reset === null) return null;
  const diff = reset - now / 1000;
  return diff > 0 ? toMinutes(diff) : null;
}

/** 残り 0 の成功の返事(2xx)から、待つ分を読む。読めなければ null(FR-006)。`now` はミリ秒 */
export function exhaustedWaitMinutes(
  service: Service,
  headers: HeaderMap,
  now: number,
): number | null {
  return waitFor(service, 200, headers, now);
}

/** FR-002 の表のとおりに上限かを決め、待つ分(1〜1,440 か null)を出す。`now` はミリ秒 */
export function classifyRateLimit(
  service: Service,
  status: number,
  headers: HeaderMap,
  now: number,
): RateLimitVerdict {
  const names = HEADER_NAMES[service];
  const limited =
    status === 429 ||
    (status === 403 &&
      (parseRemaining(service, headers) === 0 ||
        (service === "github" && readInteger(headers, names.retryAfter) !== null)));
  return { limited, waitMinutes: limited ? waitFor(service, status, headers, now) : null };
}
