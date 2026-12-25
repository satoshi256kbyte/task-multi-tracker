import { delay, http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { SourceFailure, type SourceErrorKind } from "../../src/core/errors";
import { CallMeter, collectPages, requestJson, type HttpContext } from "../../src/adapters/http";

const server = setupServer();
beforeAll(() => {
  server.listen({ onUnhandledFrame: "error" });
});
afterEach(() => {
  server.resetHandlers();
});
afterAll(() => {
  server.close();
});

const TOKEN = "SECRET-TOKEN";
const ctx: HttpContext = {
  allowedHost: "api.example.test",
  sourceLabel: "org/repo",
  headers: { Authorization: `Bearer ${TOKEN}` },
};

async function failureOf(promise: Promise<unknown>): Promise<SourceFailure> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof SourceFailure) return error;
    throw error;
  }
  throw new Error("失敗するはずが、成功した");
}

/** 受けた要求を記録する。別のホストへの通信0回、トークンの送信0回を数える */
function record(url: string, response: () => Response) {
  const seen: Request[] = [];
  server.use(
    http.all(url, ({ request }) => {
      seen.push(request.clone());
      return response();
    }),
  );
  return seen;
}

describe("requestJson の成功", () => {
  it("取得元のホストに、トークンつきで GET し、JSON とヘッダーを返す", async () => {
    const seen = record("https://api.example.test/issues", () =>
      HttpResponse.json([{ a: 1 }], { headers: { Link: "next" } }),
    );
    const result = await requestJson(ctx, "https://api.example.test/issues");
    expect(result.status).toBe(200);
    expect(result.json).toEqual([{ a: 1 }]);
    expect(result.headers.get("link")).toBe("next");
    expect(seen[0]?.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
    expect(seen[0]?.method).toBe("GET");
  });

  it("GraphQL のために、POST と本文も送れる", async () => {
    const seen = record("https://api.example.test/graphql", () => HttpResponse.json({ data: {} }));
    await requestJson(ctx, "https://api.example.test/graphql", {
      method: "POST",
      body: '{"query":"{ a }"}',
    });
    expect(seen[0]?.method).toBe("POST");
    expect(await seen[0]?.text()).toBe('{"query":"{ a }"}');
  });

  it("127.0.0.1 の http:// だけ許可する(ポートも同じとき)", async () => {
    server.use(http.get("http://127.0.0.1:18080/ok", () => HttpResponse.json({ ok: true })));
    const local: HttpContext = { ...ctx, allowedHost: "127.0.0.1:18080" };
    expect((await requestJson(local, "http://127.0.0.1:18080/ok")).json).toEqual({ ok: true });
    server.use(http.get("http://localhost:18080/ok", () => HttpResponse.json({ ok: true })));
    const localhost: HttpContext = { ...ctx, allowedHost: "localhost:18080" };
    expect((await requestJson(localhost, "http://localhost:18080/ok")).status).toBe(200);
  });
});

describe("通信先とリダイレクト(FR-018、SC-007)", () => {
  it("別のホストへのリダイレクトは、たどらず失敗にする。別のホストへの通信は0回", async () => {
    record("https://api.example.test/a", () =>
      HttpResponse.text("", { status: 302, headers: { Location: "https://evil.test/steal" } }),
    );
    const evil = record("https://evil.test/steal", () => HttpResponse.json({}));
    const failure = await failureOf(requestJson(ctx, "https://api.example.test/a"));
    expect(failure.error.kind).toBe("redirect");
    expect(evil).toHaveLength(0);
  });

  it("同じホストでも、http:// へのリダイレクトは失敗にする。通信は0回", async () => {
    record("https://api.example.test/a", () =>
      HttpResponse.text("", { status: 301, headers: { Location: "http://api.example.test/a" } }),
    );
    const plain = record("http://api.example.test/a", () => HttpResponse.json({}));
    const failure = await failureOf(requestJson(ctx, "https://api.example.test/a"));
    expect(failure.error.kind).toBe("redirect");
    expect(plain).toHaveLength(0);
  });

  it("同じホストの https:// へのリダイレクトも、たどらない", async () => {
    record("https://api.example.test/a", () =>
      HttpResponse.text("", { status: 307, headers: { Location: "https://api.example.test/b" } }),
    );
    const next = record("https://api.example.test/b", () => HttpResponse.json({}));
    expect((await failureOf(requestJson(ctx, "https://api.example.test/a"))).error.kind).toBe(
      "redirect",
    );
    expect(next).toHaveLength(0);
  });

  it("別のホストの次ページの URL は、通信0回、トークンの送信0回で失敗にする", async () => {
    const other = record("https://evil.test/page2", () => HttpResponse.json([]));
    const failure = await failureOf(requestJson(ctx, "https://evil.test/page2"));
    expect(failure.error.kind).toBe("forbiddenUrl");
    expect(other).toHaveLength(0);
  });

  it("同じホストでも、http:// の次ページの URL は失敗にする", async () => {
    const plain = record("http://api.example.test/page2", () => HttpResponse.json([]));
    expect((await failureOf(requestJson(ctx, "http://api.example.test/page2"))).error.kind).toBe(
      "forbiddenUrl",
    );
    expect(plain).toHaveLength(0);
  });

  it("127.0.0.1 と localhost 以外の http:// は許可しない。ポート違い、ユーザー情報つき、壊れた URL も", async () => {
    const local: HttpContext = { ...ctx, allowedHost: "127.0.0.1:18080" };
    const calls = record("http://127.0.0.1:9999/x", () => HttpResponse.json({}));
    for (const url of [
      "http://127.0.0.1:9999/x",
      "https://user:pw@api.example.test/x",
      "https://api.example.test.evil.test/x",
      "ftp://api.example.test/x",
      "not a url",
    ]) {
      const c = url.includes("127.0.0.1") ? local : ctx;
      expect((await failureOf(requestJson(c, url))).error.kind).toBe("forbiddenUrl");
    }
    expect(calls).toHaveLength(0);
    const insecure: HttpContext = { ...ctx, allowedHost: "api.example.test" };
    expect((await failureOf(requestJson(insecure, "http://api.example.test/x"))).error.kind).toBe(
      "forbiddenUrl",
    );
  });

  it("ホストの大文字小文字は区別しない", async () => {
    record("https://api.example.test/x", () => HttpResponse.json({ ok: 1 }));
    const result = await requestJson(
      { ...ctx, allowedHost: "API.Example.test" },
      "https://API.example.test/x",
    );
    expect(result.status).toBe(200);
  });
});

describe("HTTP の状態から SourceError への変換", () => {
  const table: [number, SourceErrorKind][] = [
    [401, "auth"],
    [403, "auth"],
    [404, "notFound"],
    [429, "rateLimit"],
    [400, "http"],
    [500, "http"],
    [503, "http"],
  ];
  it.each(table)("%i は %s になる", async (status, kind) => {
    record("https://api.example.test/x", () => HttpResponse.json({ message: "x" }, { status }));
    const failure = await failureOf(requestJson(ctx, "https://api.example.test/x"));
    expect(failure.error).toEqual({ kind, sourceLabel: "org/repo", status });
  });

  it("通信の失敗は、種類だけで、通信の例外の文を持たない", async () => {
    record("https://api.example.test/x", () => HttpResponse.error());
    const failure = await failureOf(requestJson(ctx, "https://api.example.test/x?apiKey=KEY123"));
    expect(failure.error).toEqual({ kind: "network", sourceLabel: "org/repo" });
    expect(JSON.stringify(failure)).not.toContain("KEY123");
    expect(failure.message).not.toContain("KEY123");
  });

  it("時間内に返事がなければ、timeout になる", async () => {
    server.use(
      http.get("https://api.example.test/slow", async () => {
        await delay(300);
        return HttpResponse.json({});
      }),
    );
    const failure = await failureOf(
      requestJson({ ...ctx, timeoutMs: 20 }, "https://api.example.test/slow"),
    );
    expect(failure.error.kind).toBe("timeout");
  });

  it("JSON でない返事は、invalidResponse になる", async () => {
    record("https://api.example.test/x", () => HttpResponse.text("<html>"));
    expect((await failureOf(requestJson(ctx, "https://api.example.test/x"))).error.kind).toBe(
      "invalidResponse",
    );
  });

  it("失敗の値に、トークンと URL を含まない", async () => {
    record("https://api.example.test/x", () => HttpResponse.json({}, { status: 401 }));
    const failure = await failureOf(requestJson(ctx, "https://api.example.test/x?apiKey=KEY123"));
    const text =
      JSON.stringify(failure.error) + failure.message + (failure.stack?.split("\n")[0] ?? "");
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain("KEY123");
    expect(text).not.toContain("example.test");
  });
});

describe("呼び出しの数と残り(FR-004、data-model)", () => {
  const github = (
    meter: CallMeter,
    now = () => Date.parse("2026-12-24T00:00:00Z"),
  ): HttpContext => ({
    ...ctx,
    service: "github",
    meter,
    now,
  });
  const url = "https://api.example.test/x";

  it("成功の返事の残りを読み、呼び出しを種類ごとに数える", async () => {
    record(url, () => HttpResponse.json([], { headers: { "x-ratelimit-remaining": "4998" } }));
    const meter = new CallMeter();
    await requestJson(github(meter), url, { kind: "comments" });
    await requestJson(github(meter), url);
    expect(meter.usage()).toEqual({
      total: 2,
      byKind: { issues: 1, reviews: 0, comments: 1 },
      remaining: 4998,
    });
    expect(meter.exhausted).toBe(false);
  });

  it("残りが 0 なら exhausted が立ち、返事の中身は返る。立ったら戻らない", async () => {
    let remaining = "0";
    record(url, () => HttpResponse.json([1], { headers: { "x-ratelimit-remaining": remaining } }));
    const meter = new CallMeter();
    const result = await requestJson(github(meter), url);
    expect(result.json).toEqual([1]);
    expect(meter.exhausted).toBe(true);
    remaining = "50";
    await requestJson(github(meter), url);
    expect(meter.usage().remaining).toBe(50);
    expect(meter.exhausted).toBe(true);
  });

  it("残り 0 の成功の返事では、戻る時刻から待つ分を覚える。読めなければ null", async () => {
    const reset = String(Date.parse("2026-12-24T00:00:00Z") / 1000 + 600);
    record(url, () =>
      HttpResponse.json([], {
        headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": reset },
      }),
    );
    const meter = new CallMeter();
    expect(meter.waitMinutes()).toBeNull();
    await requestJson(github(meter), url);
    expect(meter.exhausted).toBe(true);
    expect(meter.waitMinutes()).toBe(10);

    record(url, () => HttpResponse.json([], { headers: { "x-ratelimit-remaining": "0" } }));
    const unknown = new CallMeter();
    await requestJson(github(unknown), url);
    expect(unknown.exhausted).toBe(true);
    expect(unknown.waitMinutes()).toBeNull();
  });

  it("残りがあるときは、戻る時刻があっても待つ分を覚えない", async () => {
    const reset = String(Date.parse("2026-12-24T00:00:00Z") / 1000 + 600);
    record(url, () =>
      HttpResponse.json([], {
        headers: { "x-ratelimit-remaining": "5", "x-ratelimit-reset": reset },
      }),
    );
    const meter = new CallMeter();
    await requestJson(github(meter), url);
    expect(meter.waitMinutes()).toBeNull();
  });

  it("読めない返事では、前の残りを残す", async () => {
    let value = "10";
    record(url, () => HttpResponse.json([], { headers: { "x-ratelimit-remaining": value } }));
    const meter = new CallMeter();
    await requestJson(github(meter), url);
    value = "abc";
    await requestJson(github(meter), url);
    expect(meter.usage().remaining).toBe(10);
  });
});

describe("上限の変換(FR-001、FR-002)", () => {
  const url = "https://api.example.test/x";
  const at = () => Date.parse("2026-12-24T00:00:00Z");

  it("429 は rateLimit になり、待つ秒数から waitMinutes を付ける", async () => {
    record(url, () => HttpResponse.json({}, { status: 429, headers: { "retry-after": "120" } }));
    const meter = new CallMeter();
    const failure = await failureOf(
      requestJson({ ...ctx, service: "github", meter, now: at }, url),
    );
    expect(failure.error).toEqual({
      kind: "rateLimit",
      sourceLabel: "org/repo",
      status: 429,
      waitMinutes: 2,
    });
    expect(meter.exhausted).toBe(true);
  });

  it("403 で残りが 0 なら rateLimit。戻る時刻から待つ時間を出す", async () => {
    const reset = String(at() / 1000 + 600);
    record(url, () =>
      HttpResponse.json(
        {},
        { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": reset } },
      ),
    );
    const failure = await failureOf(
      requestJson({ ...ctx, service: "backlog", meter: new CallMeter(), now: at }, url),
    );
    expect(failure.error.kind).toBe("rateLimit");
    expect(failure.error.waitMinutes).toBe(10);
  });

  it("待つ時間が分からなければ、waitMinutes を付けない", async () => {
    record(url, () => HttpResponse.json({}, { status: 429 }));
    const failure = await failureOf(requestJson({ ...ctx, service: "gitlab", now: at }, url));
    expect(failure.error).toEqual({ kind: "rateLimit", sourceLabel: "org/repo", status: 429 });
  });

  it("GitHub の 403 と待つ秒数は rateLimit。GitLab の 403 と待つ秒数は auth", async () => {
    record(url, () => HttpResponse.json({}, { status: 403, headers: { "retry-after": "30" } }));
    const gh = await failureOf(requestJson({ ...ctx, service: "github", now: at }, url));
    expect(gh.error.kind).toBe("rateLimit");
    const gl = await failureOf(requestJson({ ...ctx, service: "gitlab", now: at }, url));
    expect(gl.error.kind).toBe("auth");
  });

  it("上限でない 401 と 403 は、今のまま auth", async () => {
    for (const status of [401, 403]) {
      record(url, () =>
        HttpResponse.json({}, { status, headers: { "x-ratelimit-remaining": "9" } }),
      );
      const failure = await failureOf(requestJson({ ...ctx, service: "github", now: at }, url));
      expect(failure.error.kind).toBe("auth");
    }
  });
});

describe("呼び出しの数え方(FR-008)", () => {
  const url = "https://api.example.test/x";

  it("通信の例外も数える", async () => {
    record(url, () => HttpResponse.error());
    const meter = new CallMeter();
    await failureOf(requestJson({ ...ctx, service: "github", meter }, url));
    expect(meter.usage().total).toBe(1);
  });

  it("URL の検査で拒否したものは数えない", async () => {
    const meter = new CallMeter();
    await failureOf(requestJson({ ...ctx, service: "github", meter }, "https://evil.test/x"));
    expect(meter.usage().total).toBe(0);
  });

  it("失敗の返事も数える", async () => {
    record(url, () => HttpResponse.json({}, { status: 500 }));
    const meter = new CallMeter();
    await failureOf(requestJson({ ...ctx, service: "github", meter }, url, { kind: "reviews" }));
    expect(meter.usage().byKind.reviews).toBe(1);
  });
});

describe("collectPages の shouldStop(FR-004)", () => {
  const pages = (calls: string[]) => (position: string | null) => {
    calls.push(position ?? "start");
    const n = position === null ? 1 : Number(position);
    return Promise.resolve({ items: [n], next: String(n + 1) });
  };

  it("立ったら、そのページの中身を使って止まり、next を返す", async () => {
    const calls: string[] = [];
    let stop = false;
    const result = await collectPages(
      async (position) => {
        const page = await pages(calls)(position);
        if (page.items[0] === 2) stop = true;
        return page;
      },
      null,
      20,
      () => stop,
    );
    expect(result.items).toEqual([1, 2]);
    expect(result.next).toBe("3");
    expect(result.complete).toBe(false);
    expect(calls).toHaveLength(2);
  });

  it("最後のページ(next が null)なら、止まっても取りきれた", async () => {
    const result = await collectPages(
      () => Promise.resolve({ items: [1], next: null }),
      null,
      20,
      () => true,
    );
    expect(result).toMatchObject({ next: null, complete: true });
  });
});
