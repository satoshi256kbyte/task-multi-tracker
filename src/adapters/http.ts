// 4つのアダプターが共有する通信の入口。通信先の検査、リダイレクトの拒否、ページの上限、
// HTTP の状態から SourceError への変換を、ここ1か所に置く(research R-01、docs/セキュリティ.md「通信先」)。
import { createSourceError, SourceFailure, type SourceErrorKind } from "../core/errors";
import { classifyRateLimit, exhaustedWaitMinutes, parseRemaining } from "../core/rate-limit";
import type { CallKind, CallUsage, Service } from "../core/types";

/** 1回の取得で、取得元ごとに送るページの上限(docs/外部API.md) */
export const PAGE_LIMIT = 20;
/** 1回の呼び出しのタイムアウト */
export const TIMEOUT_MS = 30_000;

const LOCAL_HOSTNAMES = new Set(["127.0.0.1", "localhost"]);

/** 取得元の1回の取得ごとに作る、呼び出しの数と残りの記録(data-model.md、research R-01) */
export class CallMeter {
  private readonly counts: Record<CallKind, number> = { issues: 0, reviews: 0, comments: 0 };
  private remaining: number | null = null;
  private stopped = false;
  private wait: number | null = null;

  /** 残りが 0 になったか、上限に当たった。一度立ったら戻さない */
  get exhausted(): boolean {
    return this.stopped;
  }

  record(kind: CallKind): void {
    this.counts[kind] += 1;
  }

  /** 残りが 0 の返事から読めた、待つ分(1〜1,440)。読めなければ null(FR-006) */
  waitMinutes(): number | null {
    return this.wait;
  }

  /** 読めた残りで上書きする。読めなければ前の値を残す。残りが 0 のとき、読めた待つ分を覚える */
  observe(remaining: number | null, waitMinutes: number | null = null): void {
    if (remaining === null) return;
    this.remaining = remaining;
    if (remaining !== 0) return;
    this.stopped = true;
    if (waitMinutes !== null) this.wait = waitMinutes;
  }

  stop(): void {
    this.stopped = true;
  }

  usage(): CallUsage {
    const { issues, reviews, comments } = this.counts;
    return {
      total: issues + reviews + comments,
      byKind: { issues, reviews, comments },
      remaining: this.remaining,
    };
  }
}

export interface HttpContext {
  /** 通信してよいホスト(ポートを含む)。API の呼び先のホスト */
  allowedHost: string;
  /** 失敗の通知に出す取得元の表示名。URL ではない */
  sourceLabel: string;
  /** トークンを含むヘッダー。allowedHost にだけ送る */
  headers: Readonly<Record<string, string>>;
  timeoutMs?: number;
  /** 上限の判定とヘッダーの読み方を決める。ないときは 429 だけを上限にする */
  service?: Service;
  /** 呼び出しの数と残りを記録する。なければ数えない */
  meter?: CallMeter | undefined;
  /** 今の時刻(ミリ秒)。待つ時間の計算に使う。なければ `Date.now` */
  now?: () => number;
}

export interface HttpResult {
  status: number;
  json: unknown;
  headers: Headers;
}

export interface RequestInitLite {
  method?: "GET" | "POST";
  body?: string;
  headers?: Readonly<Record<string, string>>;
  /** 呼び出しの種類。呼ぶ側が渡す。なければ課題 */
  kind?: CallKind;
}

function fail(
  ctx: HttpContext,
  kind: SourceErrorKind,
  status?: number,
  waitMinutes?: number,
): SourceFailure {
  return new SourceFailure(
    createSourceError(kind, ctx.sourceLabel, status, undefined, waitMinutes),
  );
}

function headerMap(headers: Headers): Record<string, string> {
  const map: Record<string, string> = {};
  headers.forEach((value, name) => {
    map[name.toLowerCase()] = value;
  });
  return map;
}

/** https:// で、ユーザー情報がなく、ホストが通信してよいホストと同じときだけ許可する。例外はローカルの http:// */
function isAllowedUrl(raw: string, allowedHost: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  const schemeOk =
    url.protocol === "https:" || (url.protocol === "http:" && LOCAL_HOSTNAMES.has(url.hostname));
  return (
    schemeOk && url.username === "" && url.password === "" && url.host === allowedHost.toLowerCase()
  );
}

function kindForStatus(status: number): SourceErrorKind {
  if (status === 401 || status === 403) return "auth";
  if (status === 404) return "notFound";
  if (status === 429) return "rateLimit";
  return "http";
}

/** 返事の状態と残りを読み、`CallMeter` を更新し、上限なら投げる */
function inspectResponse(ctx: HttpContext, response: Response): void {
  const headers = headerMap(response.headers);
  const service = ctx.service;
  if (service !== undefined && ctx.meter !== undefined) {
    const remaining = parseRemaining(service, headers);
    // 残り 0 の返事だけ、戻る時刻などから待つ分を読む(FR-006)
    const wait =
      remaining === 0 && response.status < 400
        ? exhaustedWaitMinutes(service, headers, (ctx.now ?? Date.now)())
        : null;
    ctx.meter.observe(remaining, wait);
  }
  if (response.status < 400) return;
  if (service === undefined) {
    if (response.status === 429) ctx.meter?.stop();
    throw fail(ctx, kindForStatus(response.status), response.status);
  }
  const verdict = classifyRateLimit(service, response.status, headers, (ctx.now ?? Date.now)());
  if (verdict.limited) {
    ctx.meter?.stop();
    throw fail(ctx, "rateLimit", response.status, verdict.waitMinutes ?? undefined);
  }
  throw fail(ctx, kindForStatus(response.status), response.status);
}

/** 通信先を検査してから、リダイレクトをたどらずに JSON を取る。失敗は SourceFailure で投げる */
export async function requestJson(
  ctx: HttpContext,
  url: string,
  init: RequestInitLite = {},
): Promise<HttpResult> {
  if (!isAllowedUrl(url, ctx.allowedHost)) throw fail(ctx, "forbiddenUrl");

  ctx.meter?.record(init.kind ?? "issues");
  let response: Response;
  try {
    const request: RequestInit = {
      method: init.method ?? "GET",
      headers: { Accept: "application/json", ...ctx.headers, ...init.headers },
      redirect: "manual",
      signal: AbortSignal.timeout(ctx.timeoutMs ?? TIMEOUT_MS),
    };
    if (init.body !== undefined) request.body = init.body;
    response = await fetch(url, request);
  } catch (error) {
    // 通信の例外の文には URL が入りうるので、種類だけを使う(R-02)
    const name = error instanceof Error ? error.name : "";
    throw fail(ctx, name === "TimeoutError" || name === "AbortError" ? "timeout" : "network");
  }

  if (response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400)) {
    throw fail(ctx, "redirect");
  }
  inspectResponse(ctx, response);

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw fail(ctx, "invalidResponse");
  }
  return { status: response.status, json, headers: response.headers };
}

/** 残りが 0 になったか、上限に当たったか。`collectPages` の `shouldStop` に渡す(FR-004) */
export function exhaustedOf(ctx: HttpContext): () => boolean {
  return () => ctx.meter?.exhausted === true;
}

export interface Page<T> {
  items: T[];
  /** 次に取る位置。最後のページなら null */
  next: string | null;
}

export interface CollectedPages<T> {
  items: T[];
  /** 上限に届いて止まったときの、次に取る位置。取りきれたら null */
  next: string | null;
  /** ページの上限に届かずに取りきれたか */
  complete: boolean;
  /** 呼んだページの数 */
  pages: number;
}

/** ページを1つずつ、上限まで取る。上限に届いたら、次の位置を返して止まる */
export async function collectPages<T>(
  fetchPage: (position: string | null) => Promise<Page<T>>,
  start: string | null,
  maxPages: number = PAGE_LIMIT,
  /** 真になったら、そのページの中身を使って止まる(残りが 0。FR-004) */
  shouldStop: () => boolean = () => false,
): Promise<CollectedPages<T>> {
  const items: T[] = [];
  let position = start;
  let pages = 0;
  while (pages < maxPages) {
    const page = await fetchPage(position);
    pages += 1;
    items.push(...page.items);
    position = page.next;
    if (position === null || shouldStop()) break;
  }
  return { items, next: position, complete: position === null, pages };
}
