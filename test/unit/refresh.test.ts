import { describe, expect, it } from "vitest";
import type { FetchOptions, FetchResult } from "../../src/adapters/types";
import type { ResolvedSource } from "../../src/config/settings";
import type { TokenLookup } from "../../src/config/env";
import { createSourceError, SourceFailure } from "../../src/core/errors";
import { sourcesInScope } from "../../src/core/view-state";
import type { CacheFile, Service, Task } from "../../src/core/types";
import {
  notificationsFor,
  RunLock,
  refreshSources,
  type RefreshDeps,
} from "../../src/extension/refresh";

const TOKEN = "super-secret-token";
const SECRET_URL = "https://example.backlog.com/api/v2/issues?apiKey=super-secret-token";

function source(service: Service, key: string, label: string): ResolvedSource {
  return { key, service, host: "h.example", url: `https://h.example/${label}`, label };
}
const A = source("backlog", "backlog:h.example/projects/A", "A");
const B = source("github", "github:h.example/org/b", "org/b");
const C = source("gitlab", "gitlab:h.example/g/c", "g/c");

function task(id: string, service: Service, over: Partial<Task> = {}): Task {
  return {
    id,
    kind: "issue",
    service,
    title: `題名 ${id}`,
    status: "open",
    closed: false,
    assignee: null,
    start: null,
    due: null,
    url: "https://example.com/x",
    updatedAt: "2026-12-01T00:00:00Z",
    ...over,
  };
}

const NOW = new Date("2026-12-22T10:00:00.000Z");
const OLD = "2026-12-01T00:00:00.000Z";

function cacheOf(): CacheFile {
  return {
    version: 2,
    sources: {
      [A.key]: { fetchedAt: OLD, complete: true, tasks: [task("a1", "backlog")], refetch: null },
      [B.key]: {
        fetchedAt: OLD,
        complete: true,
        tasks: [task("b1", "github"), task("b2", "github")],
        refetch: null,
      },
      [C.key]: { fetchedAt: OLD, complete: true, tasks: [task("c1", "gitlab")], refetch: null },
    },
  };
}

type Handler = (
  source: ResolvedSource,
  options: FetchOptions,
) => FetchResult | Promise<FetchResult>;

function depsOf(
  handler: Handler,
  lookup: (s: ResolvedSource) => TokenLookup = () => ({ kind: "token", token: TOKEN }),
): { deps: RefreshDeps; calls: { key: string; since: string | null }[] } {
  const calls: { key: string; since: string | null }[] = [];
  return {
    calls,
    deps: {
      lookupToken: lookup,
      now: () => NOW,
      fetchSource: async (s, _token, options) => {
        calls.push({ key: s.key, since: options.since });
        return handler(s, options);
      },
    },
  };
}

const done = (tasks: Task[]): FetchResult => ({ tasks, complete: true, next: null });

describe("refreshSources(FR-004、FR-005)", () => {
  it("渡した取得元だけを順に取り、前回の時刻以降を頼む。範囲の外は変えない", async () => {
    const { deps, calls } = depsOf(() => done([]));
    const { cache } = await refreshSources([B, C], cacheOf(), deps);
    expect(calls).toEqual([
      { key: B.key, since: OLD },
      { key: C.key, since: OLD },
    ]);
    expect(cache.sources[A.key]).toEqual(cacheOf().sources[A.key]);
  });

  it("範囲(サービス)から取得元を選んでも、その取得元だけを取る", async () => {
    const { deps, calls } = depsOf(() => done([]));
    await refreshSources(
      sourcesInScope([A, B, C], { kind: "service", service: "github" }),
      cacheOf(),
      deps,
    );
    expect(calls.map((c) => c.key)).toEqual([B.key]);
  });

  it("変わった課題だけ入れ替え、変わっていない課題は残し、時刻を取得を始めた時刻にする", async () => {
    const { deps } = depsOf(() =>
      done([task("b1", "github", { title: "新しい題名" }), task("b3", "github")]),
    );
    const { cache, outcomes } = await refreshSources([B], cacheOf(), deps);
    const entry = cache.sources[B.key];
    expect(entry?.tasks.map((t) => [t.id, t.title])).toEqual([
      ["b1", "新しい題名"],
      ["b2", "題名 b2"],
      ["b3", "題名 b3"],
    ]);
    expect(entry?.fetchedAt).toBe(NOW.toISOString());
    expect(entry?.complete).toBe(true);
    expect(outcomes).toEqual([{ sourceKey: B.key, sourceLabel: "org/b", result: "updated" }]);
  });

  it("一度も取っていない取得元は since なしで全件を取り、項目を作る", async () => {
    const { deps, calls } = depsOf(() => done([task("a1", "backlog")]));
    const { cache } = await refreshSources([A], { version: 2, sources: {} }, deps);
    expect(calls[0]?.since).toBeNull();
    expect(cache.sources[A.key]).toMatchObject({ fetchedAt: NOW.toISOString(), complete: true });
  });

  it("失敗した取得元は前回のまま、他の取得元は新しくなり、種類が分かる", async () => {
    const { deps } = depsOf((s) => {
      if (s.key === B.key) throw new SourceFailure(createSourceError("auth", "org/b", 401));
      return done([task("c9", "gitlab")]);
    });
    const before = cacheOf();
    const { cache, outcomes } = await refreshSources([A, B, C], before, deps);
    expect(cache.sources[B.key]).toEqual(before.sources[B.key]);
    expect(cache.sources[C.key]?.fetchedAt).toBe(NOW.toISOString());
    expect(cache.sources[A.key]?.fetchedAt).toBe(NOW.toISOString());
    expect(outcomes[1]).toEqual({
      sourceKey: B.key,
      sourceLabel: "org/b",
      result: "failed",
      error: { kind: "auth", sourceLabel: "org/b", status: 401 },
    });
    expect(notificationsFor("案件A", outcomes).join("\n")).toContain("期限切れ");
  });

  it("元の入力の控えを書き換えない", async () => {
    const { deps } = depsOf(() => done([task("zz", "github")]));
    const before = cacheOf();
    const snapshot = JSON.stringify(before);
    await refreshSources([B], before, deps);
    expect(JSON.stringify(before)).toBe(snapshot);
  });
});

describe("環境変数と設定が足りないとき(FR-015)", () => {
  it("環境変数がなければ取りに行かず、どの環境変数かを伝え、前回のまま残す", async () => {
    const { deps, calls } = depsOf(
      () => done([]),
      () => ({ kind: "missing", envName: "GITHUB_TOKEN_X" }),
    );
    const before = cacheOf();
    const { cache, outcomes } = await refreshSources([B], before, deps);
    expect(calls).toHaveLength(0);
    expect(cache).toEqual(before);
    expect(outcomes[0]?.error).toEqual({
      kind: "missingToken",
      sourceLabel: "org/b",
      envName: "GITHUB_TOKEN_X",
    });
    expect(notificationsFor("案件A", outcomes).join("\n")).toContain("GITHUB_TOKEN_X");
  });

  it("トークンの設定がなければ取りに行かず、設定が足りないと伝える", async () => {
    const { deps, calls } = depsOf(
      () => done([]),
      () => ({ kind: "noRule" }),
    );
    const { outcomes } = await refreshSources([B], cacheOf(), deps);
    expect(calls).toHaveLength(0);
    expect(outcomes[0]?.error?.kind).toBe("missingCredentials");
  });
});

describe("取りきれなかった更新(FR-016、R-03)", () => {
  it("取れた分を統合し、時刻を進めず、complete を false にして、伝える", async () => {
    const { deps } = depsOf(() => ({
      tasks: [task("b9", "github")],
      complete: false,
      next: "x",
    }));
    const before = cacheOf();
    const { cache, outcomes } = await refreshSources([B], before, deps);
    const entry = cache.sources[B.key];
    expect(entry?.tasks.map((t) => t.id)).toEqual(["b1", "b2", "b9"]);
    expect(entry?.fetchedAt).toBe(OLD);
    expect(entry?.complete).toBe(false);
    expect(outcomes[0]?.result).toBe("incomplete");
    const text = notificationsFor("案件A", outcomes).join("\n");
    expect(text).toContain("取りきれていません");
    // 更新は続きを取らないので、最後まで取る方法として全部取り直すを伝える
    expect(text).toContain("全部取り直す");
    expect(text).not.toContain("もう一度更新を押して");
  });

  it("全部取り直しの続きを変えない", async () => {
    const entry = cacheOf().sources[B.key];
    if (entry === undefined) throw new Error("fixture");
    const progress = { startedAt: OLD, stream: "issues" as const, next: "3", seenIds: ["b1"] };
    const withRefetch: CacheFile = {
      version: 2,
      sources: { [B.key]: { ...entry, refetch: progress } },
    };
    const { deps } = depsOf(() => done([task("b1", "github")]));
    const { cache } = await refreshSources([B], withRefetch, deps);
    expect(cache.sources[B.key]?.refetch).toEqual(progress);
  });

  it("一度も取っていない取得元が取りきれなくても、取れた分が入り、時刻は未取得のまま", async () => {
    const { deps } = depsOf(() => ({ tasks: [task("a1", "backlog")], complete: false, next: "1" }));
    const { cache } = await refreshSources([A], { version: 2, sources: {} }, deps);
    expect(cache.sources[A.key]?.tasks).toHaveLength(1);
    expect(cache.sources[A.key]?.complete).toBe(false);
    const { deps: again, calls } = depsOf(() => done([]));
    await refreshSources([A], cache, again);
    expect(calls[0]?.since).toBeNull();
  });

  it("429 は前回のまま残し、時間をおいて押すよう伝える", async () => {
    const { deps } = depsOf(() => {
      throw new SourceFailure(createSourceError("rateLimit", "org/b", 429));
    });
    const before = cacheOf();
    const { cache, outcomes } = await refreshSources([B], before, deps);
    expect(cache).toEqual(before);
    expect(notificationsFor("案件A", outcomes).join("\n")).toContain("時間をおいて");
  });
});

describe("失敗の通知にトークンと URL を入れない(FR-014、SC-006)", () => {
  it("通信の例外の文に URL とトークンが入っていても、結果と通知に出ない", async () => {
    const { deps } = depsOf(() => {
      throw new Error(`fetch failed: ${SECRET_URL}`);
    });
    const { cache, outcomes } = await refreshSources([A, B], cacheOf(), deps);
    const text =
      JSON.stringify({ outcomes, cache }) + notificationsFor("案件A", outcomes).join("\n");
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain("apiKey");
    expect(text).not.toContain("https://example.backlog.com");
    expect(text).not.toContain("fetch failed");
    expect(outcomes.every((o) => o.result === "failed")).toBe(true);
  });

  it("通知は案件名と取得元の表示名と状態の番号だけで作る。成功だけなら通知はない", async () => {
    const { deps } = depsOf((s) => {
      if (s.key === A.key) throw new SourceFailure(createSourceError("http", "A", 503));
      return done([]);
    });
    const { outcomes } = await refreshSources([A, B], cacheOf(), deps);
    const notes = notificationsFor("案件A", outcomes);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain("案件A");
    expect(notes[0]).toContain("A");
    expect(notes[0]).toContain("503");
    const ok = await refreshSources([B], cacheOf(), depsOf(() => done([])).deps);
    expect(notificationsFor("案件A", ok.outcomes)).toEqual([]);
  });
});

describe("RunLock(FR-004、R-04)", () => {
  it("実行中の2回目は受け付けず、終われば受け付ける", async () => {
    const lock = new RunLock();
    let release: () => void = () => undefined;
    const first = lock.tryRun(
      () =>
        new Promise<string>((resolve) => {
          release = () => {
            resolve("first");
          };
        }),
    );
    expect(lock.running).toBe(true);
    expect(await lock.tryRun(() => Promise.resolve("second"))).toEqual({ ran: false });
    release();
    expect(await first).toEqual({ ran: true, value: "first" });
    expect(lock.running).toBe(false);
    expect(await lock.tryRun(() => Promise.resolve("third"))).toEqual({
      ran: true,
      value: "third",
    });
  });

  it("失敗しても、実行中の印を外す", async () => {
    const lock = new RunLock();
    await expect(lock.tryRun(() => Promise.reject(new Error("x")))).rejects.toThrow("x");
    expect(lock.running).toBe(false);
  });
});
