import { describe, expect, it } from "vitest";
import type {
  CommentResult,
  CsvFetchResult,
  FetchOptions,
  FetchResult,
} from "../../src/adapters/types";
import type { ResolvedSource } from "../../src/config/settings";
import type { TokenLookup } from "../../src/config/env";
import { createSourceError, SourceFailure } from "../../src/core/errors";
import { sourcesInScope } from "../../src/core/view-state";
import type { CacheFile, SourceCache, Service, Task } from "../../src/core/types";
import {
  notificationsFor,
  RateLimitGate,
  RunLock,
  refreshSources,
  usageLines,
  type RefreshDeps,
} from "../../src/extension/refresh";

const TOKEN = "super-secret-token";
const SECRET_URL = "https://example.backlog.com/api/v2/issues?apiKey=super-secret-token";

function source(service: Service, key: string, label: string): ResolvedSource {
  return {
    sourceId: key,
    key,
    service,
    host: "h.example",
    url: `https://h.example/${label}`,
    label,
  };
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
    closedAt: null,
    updatedAt: "2026-12-01T00:00:00Z",
    refs: [],
    commentRefs: [],
    review: null,
    ...over,
  };
}

const NOW = new Date("2026-12-22T10:00:00.000Z");
const OLD = "2026-12-01T00:00:00.000Z";

function entryOf(cache: CacheFile, key: string): SourceCache {
  const entry = cache.sources[key];
  if (entry === undefined) throw new Error(`控えに ${key} がありません`);
  return entry;
}

function cacheOf(): CacheFile {
  return {
    version: 5,
    sources: {
      [A.key]: {
        fetchedAt: OLD,
        complete: true,
        tasks: [task("a1", "backlog")],
        commentsSince: null,
        refetch: null,
      },
      [B.key]: {
        fetchedAt: OLD,
        complete: true,
        tasks: [task("b1", "github"), task("b2", "github")],
        commentsSince: null,
        refetch: null,
      },
      [C.key]: {
        fetchedAt: OLD,
        complete: true,
        tasks: [task("c1", "gitlab")],
        commentsSince: null,
        refetch: null,
      },
    },
  };
}

type Handler = (
  source: ResolvedSource,
  options: FetchOptions,
) => FetchResult | Promise<FetchResult>;

type CommentHandler = (
  source: ResolvedSource,
  since: string | null,
) => CommentResult | Promise<CommentResult>;

const noComments: CommentHandler = (_s, since) => ({
  refs: new Map(),
  next: since,
  status: "done",
});

function depsOf(
  handler: Handler,
  lookup: (s: ResolvedSource, projectKey?: string) => TokenLookup = () => ({
    kind: "token",
    token: TOKEN,
    envName: "TMT_TOKEN",
    baseEnvName: "TMT_TOKEN",
  }),
  comments: CommentHandler = noComments,
): {
  deps: RefreshDeps;
  calls: { key: string; since: string | null }[];
  commentCalls: { key: string; since: string | null }[];
} {
  const calls: { key: string; since: string | null }[] = [];
  const commentCalls: { key: string; since: string | null }[] = [];
  return {
    calls,
    commentCalls,
    deps: {
      lookupToken: lookup,
      needsConfirmation: () => false,
      confirmDestination: () => Promise.resolve(true),
      now: () => NOW,
      fetchComments: async (s, _token, since) => {
        commentCalls.push({ key: s.key, since });
        return comments(s, since);
      },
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
    expect(outcomes).toEqual([
      {
        sourceKey: B.key,
        sourceLabel: "org/b",
        result: "updated",
        usage: expect.anything() as unknown,
      },
    ]);
  });

  it("一度も取っていない取得元は since なしで全件を取り、項目を作る", async () => {
    const { deps, calls } = depsOf(() => done([task("a1", "backlog")]));
    const { cache } = await refreshSources([A], { version: 5, sources: {} }, deps);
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
      usage: expect.anything() as unknown,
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
      () => ({ kind: "missing", envNames: ["GITHUB_TOKEN_X"] }),
    );
    const before = cacheOf();
    const { cache, outcomes } = await refreshSources([B], before, deps);
    expect(calls).toHaveLength(0);
    expect(cache).toEqual(before);
    expect(outcomes[0]?.error).toEqual({
      kind: "missingToken",
      sourceLabel: "org/b",
      envNames: ["GITHUB_TOKEN_X"],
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
      version: 5,
      sources: { [B.key]: { ...entry, refetch: progress } },
    };
    const { deps } = depsOf(() => done([task("b1", "github")]));
    const { cache } = await refreshSources([B], withRefetch, deps);
    expect(cache.sources[B.key]?.refetch).toEqual(progress);
  });

  it("一度も取っていない取得元が取りきれなくても、取れた分が入り、時刻は未取得のまま", async () => {
    const { deps } = depsOf(() => ({ tasks: [task("a1", "backlog")], complete: false, next: "1" }));
    const { cache } = await refreshSources([A], { version: 5, sources: {} }, deps);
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

describe("refreshSources のコメント(FR-003、FR-006、FR-007、SC-006)", () => {
  const commentsOf =
    (refs: [string, string[]][], next: string, status: "done" | "partial") =>
    (): CommentResult => ({ refs: new Map(refs), next, status });

  it("課題が成功した取得元だけ、commentsSince から読み、commentRefs に足して位置を進める", async () => {
    const { deps, commentCalls } = depsOf(
      () => done([]),
      undefined,
      commentsOf([["b1", ["github:h.example/org/b#9"]]], "2026-12-20T00:00:00Z", "done"),
    );
    const before = cacheOf();
    before.sources[B.key] = { ...entryOf(before, B.key), commentsSince: "2026-12-10T00:00:00Z" };
    const { cache, outcomes } = await refreshSources([B], before, deps);
    expect(commentCalls).toEqual([{ key: B.key, since: "2026-12-10T00:00:00Z" }]);
    const entry = cache.sources[B.key];
    expect(entry?.tasks.find((t) => t.id === "b1")?.commentRefs).toEqual([
      "github:h.example/org/b#9",
    ]);
    expect(entry?.tasks.find((t) => t.id === "b2")?.commentRefs).toEqual([]);
    expect(entry?.commentsSince).toBe("2026-12-20T00:00:00Z");
    expect(outcomes[0]?.comments).toBeUndefined();
  });

  it("2回目は、前の参照に足し、重複は先に出た方に残す", async () => {
    const before = cacheOf();
    before.sources[B.key] = {
      ...entryOf(before, B.key),
      tasks: [task("b1", "github", { commentRefs: ["x:1", "x:2"] }), task("b2", "github")],
    };
    const { deps } = depsOf(
      () => done([]),
      undefined,
      commentsOf([["b1", ["x:2", "x:3"]]], "p2", "done"),
    );
    const { cache } = await refreshSources([B], before, deps);
    expect(cache.sources[B.key]?.tasks.find((t) => t.id === "b1")?.commentRefs).toEqual([
      "x:1",
      "x:2",
      "x:3",
    ]);
  });

  it("コメントが失敗しても、課題は新しくなり、commentsSince と commentRefs は前のまま。comments は failed", async () => {
    const { deps } = depsOf(
      () => done([task("b1", "github", { title: "新しい題名" })]),
      undefined,
      () => {
        throw new SourceFailure(createSourceError("network", "org/b"));
      },
    );
    const before = cacheOf();
    before.sources[B.key] = {
      ...entryOf(before, B.key),
      commentsSince: "p1",
      tasks: [task("b1", "github", { commentRefs: ["x:1"] }), task("b2", "github")],
    };
    const { cache, outcomes } = await refreshSources([B], before, deps);
    const entry = cache.sources[B.key];
    expect(entry?.tasks.find((t) => t.id === "b1")?.title).toBe("新しい題名");
    expect(entry?.tasks.find((t) => t.id === "b1")?.commentRefs).toEqual(["x:1"]);
    expect(entry?.commentsSince).toBe("p1");
    expect(entry?.fetchedAt).toBe(NOW.toISOString());
    expect(outcomes).toEqual([
      {
        sourceKey: B.key,
        sourceLabel: "org/b",
        result: "updated",
        comments: "failed",
        usage: expect.anything() as unknown,
      },
    ]);
  });

  it("上限(partial)では、そこまでを使って位置を進め、comments は partial", async () => {
    const { deps } = depsOf(
      () => done([]),
      undefined,
      commentsOf([["b2", ["x:5"]]], "p9", "partial"),
    );
    const { cache, outcomes } = await refreshSources([B], cacheOf(), deps);
    expect(cache.sources[B.key]?.commentsSince).toBe("p9");
    expect(cache.sources[B.key]?.tasks.find((t) => t.id === "b2")?.commentRefs).toEqual(["x:5"]);
    expect(outcomes[0]?.comments).toBe("partial");
    expect(outcomes[0]?.result).toBe("updated");
  });

  it("課題が失敗した取得元では、コメントを読まない", async () => {
    const { deps, commentCalls } = depsOf(() => {
      throw new SourceFailure(createSourceError("auth", "org/b", 401));
    });
    const { outcomes } = await refreshSources([B], cacheOf(), deps);
    expect(commentCalls).toEqual([]);
    expect(outcomes[0]?.result).toBe("failed");
    expect(outcomes[0]?.comments).toBeUndefined();
  });

  it("控えにないタスクへのコメントは足さない", async () => {
    const { deps } = depsOf(
      () => done([]),
      undefined,
      commentsOf([["nothing", ["x:1"]]], "p1", "done"),
    );
    const { cache } = await refreshSources([B], cacheOf(), deps);
    expect(cache.sources[B.key]?.tasks.map((t) => t.id)).toEqual(["b1", "b2"]);
  });

  it("通信の失敗は種類だけが残り、例外の文は残らない", async () => {
    const { deps } = depsOf(
      () => done([]),
      undefined,
      () => {
        throw new Error(SECRET_URL);
      },
    );
    const { cache, outcomes } = await refreshSources([B], cacheOf(), deps);
    expect(outcomes[0]?.comments).toBe("failed");
    expect(JSON.stringify({ cache, outcomes })).not.toContain(TOKEN);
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

describe("PR/MR の状態の読み直し(FR-009、FR-012、FR-016)", () => {
  const before = { approval: "none", ci: "running", conflict: false } as const;
  const after = { approval: "approved", ci: "success", conflict: false } as const;
  const pr = (id: string, over: Partial<Task> = {}) =>
    task(id, "github", { kind: "pull_request", review: before, ...over });
  const cacheWithPr = (): CacheFile => ({
    version: 5,
    sources: {
      [B.key]: {
        fetchedAt: OLD,
        complete: true,
        tasks: [pr("b1"), pr("b2", { review: null })],
        commentsSince: null,
        refetch: null,
      },
    },
  });

  it("更新の時刻が同じで、状態だけが変わったときも置き換える", async () => {
    const { deps } = depsOf(() => ({
      ...done([]),
      reviews: { states: new Map([["b1", after]]), failed: false },
    }));
    const { cache, outcomes } = await refreshSources([B], cacheWithPr(), deps);
    const tasks = entryOf(cache, B.key).tasks;
    expect(tasks.map((t) => t.review)).toEqual([after, null]);
    expect(outcomes[0]?.reviewFailed).toBeUndefined();
  });

  it("状態の取得だけが失敗したら、課題と PR は成功のまま、fetchedAt は進み、review は null、reviewFailed が立つ", async () => {
    const { deps } = depsOf(() => ({
      ...done([task("b3", "github")]),
      reviews: { states: null, failed: true },
    }));
    const { cache, outcomes } = await refreshSources([B], cacheWithPr(), deps);
    const entry = entryOf(cache, B.key);
    expect(entry.fetchedAt).toBe(NOW.toISOString());
    expect(entry.tasks.map((t) => t.id)).toEqual(["b1", "b2", "b3"]);
    expect(entry.tasks.map((t) => t.review)).toEqual([null, null, null]);
    expect(outcomes[0]).toMatchObject({ result: "updated", reviewFailed: true });
    expect(outcomes[0]?.error).toBeUndefined();
  });

  it("課題のページの上限に届いたときだけ fetchedAt が進まない", async () => {
    const { deps } = depsOf(() => ({
      tasks: [],
      complete: false,
      next: "c1",
      reviews: { states: new Map(), failed: false },
    }));
    const { cache } = await refreshSources([B], cacheWithPr(), deps);
    expect(entryOf(cache, B.key).fetchedAt).toBe(OLD);
  });

  it("上限で一部だけ読めたときは、読めたものを使い、残りは null で reviewFailed が立つ", async () => {
    const { deps } = depsOf(() => ({
      ...done([]),
      reviews: { states: new Map([["b1", after]]), failed: true },
    }));
    const { cache, outcomes } = await refreshSources([B], cacheWithPr(), deps);
    expect(entryOf(cache, B.key).tasks.map((t) => t.review)).toEqual([after, null]);
    expect(outcomes[0]?.reviewFailed).toBe(true);
  });

  it("マージされた PR の札は消える", async () => {
    const { deps } = depsOf(() => ({
      ...done([pr("b1", { closed: true, status: "merged", review: null })]),
      reviews: { states: new Map(), failed: false },
    }));
    const { cache } = await refreshSources([B], cacheWithPr(), deps);
    expect(entryOf(cache, B.key).tasks[0]?.review).toBeNull();
  });

  it("課題の取得が失敗した取得元は、課題と時刻は前のままで、開いている PR の札は「不明」(review は null)", async () => {
    const { deps } = depsOf(() => {
      throw new SourceFailure(createSourceError("http", B.label, 500));
    });
    const { cache, outcomes } = await refreshSources([B], cacheWithPr(), deps);
    const entry = entryOf(cache, B.key);
    expect(entry.tasks.map((t) => t.id)).toEqual(["b1", "b2"]);
    expect(entry.fetchedAt).toBe(OLD);
    expect(entry.tasks.map((t) => t.review)).toEqual([null, null]);
    expect(outcomes[0]?.reviewFailed).toBeUndefined();
  });

  it("環境変数がない取得元も、開いている PR の札は「不明」になり、取りに行かない", async () => {
    const { deps, calls } = depsOf(
      () => done([]),
      () => ({ kind: "missing", envNames: ["GITHUB_TOKEN_X"] }),
    );
    const { cache } = await refreshSources([B], cacheWithPr(), deps);
    expect(calls).toHaveLength(0);
    const entry = entryOf(cache, B.key);
    expect(entry.fetchedAt).toBe(OLD);
    expect(entry.tasks.map((t) => t.review)).toEqual([null, null]);
  });
});

describe("残り 0 で取りきれなかったときの待つ分(FR-006)", () => {
  it("incomplete の結果に待つ分が入り、通知に「あと n 分」を出す", async () => {
    const { deps } = depsOf((_s, options) => {
      options.meter?.observe(0, 12);
      return { tasks: [], complete: false, next: "2" };
    });
    const { outcomes } = await refreshSources([B], cacheOf(), deps);
    expect(outcomes[0]).toMatchObject({ result: "incomplete", waitMinutes: 12 });
    expect(notificationsFor("案件A", outcomes)).toEqual([
      "案件A: org/b: 取りきれていません。まだ変わった課題が残っています。あと 12 分ほど待って更新を押すか、全部取り直すを押してください",
    ]);
  });

  it("待つ分が読めないときは、入れず、今の文のまま", async () => {
    const { deps } = depsOf((_s, options) => {
      options.meter?.observe(0);
      return { tasks: [], complete: false, next: "2" };
    });
    const { outcomes } = await refreshSources([B], cacheOf(), deps);
    expect(outcomes[0]).not.toHaveProperty("waitMinutes");
    expect(notificationsFor("案件A", outcomes)).toEqual([
      "案件A: org/b: 取りきれていません。まだ変わった課題が残っています。全部取り直すを押すと、最後まで取れます",
    ]);
  });

  it("課題を取りきれて、コメントが残り 0 で止まったときは、待つ分を入れず通知も出さない", async () => {
    const { deps } = depsOf((_s, options) => {
      options.meter?.observe(0, 12);
      return done([task("b1", "github")]);
    });
    const { outcomes } = await refreshSources([B], cacheOf(), deps);
    expect(outcomes[0]).toMatchObject({ result: "updated", comments: "rateLimited" });
    expect(outcomes[0]).not.toHaveProperty("waitMinutes");
    expect(notificationsFor("案件A", outcomes)).toEqual([]);
  });
});

describe("refreshSources の呼び出しの上限(FR-002、FR-003、FR-006、SC-006)", () => {
  it("最初の呼び出しから 429 で断られた取得元は前回のまま、待つ分が入り、他は新しくなる", async () => {
    const { deps } = depsOf((s) => {
      if (s.key === B.key) {
        throw new SourceFailure(createSourceError("rateLimit", "org/b", 429, undefined, 7));
      }
      return done([task("c9", "gitlab")]);
    });
    const before = cacheOf();
    const { cache, outcomes } = await refreshSources([B, C], before, deps);
    expect(cache.sources[B.key]).toEqual(before.sources[B.key]);
    expect(cache.sources[B.key]?.fetchedAt).toBe(OLD);
    expect(cache.sources[C.key]?.fetchedAt).toBe(NOW.toISOString());
    expect(outcomes[0]).toEqual({
      sourceKey: B.key,
      sourceLabel: "org/b",
      result: "failed",
      error: { kind: "rateLimit", sourceLabel: "org/b", status: 429, waitMinutes: 7 },
      usage: expect.anything() as unknown,
    });
    expect(notificationsFor("案件A", outcomes).join("\n")).toContain("あと 7 分");
  });

  it("待つ時間が分からない上限は waitMinutes なし。上限でない 403 は auth のまま", async () => {
    const { deps } = depsOf((s) => {
      if (s.key === B.key) {
        throw new SourceFailure(createSourceError("rateLimit", "org/b", 403));
      }
      throw new SourceFailure(createSourceError("auth", "g/c", 403));
    });
    const { outcomes } = await refreshSources([B, C], cacheOf(), deps);
    expect(outcomes[0]?.error).toEqual({ kind: "rateLimit", sourceLabel: "org/b", status: 403 });
    expect(outcomes[1]?.error).toEqual({ kind: "auth", sourceLabel: "g/c", status: 403 });
  });
});

describe("残り 0 で止まったあとの控え(FR-003、FR-004、SC-002、data-model の表)", () => {
  const stopAfter =
    (tasks: Task[], complete: boolean) =>
    (_s: ResolvedSource, options: FetchOptions): FetchResult => {
      options.meter?.observe(0);
      return { tasks, complete, next: complete ? null : "3" };
    };

  it("取得ごとに CallMeter を渡す", async () => {
    let meter: unknown;
    const { deps } = depsOf((_s, options) => {
      meter = options.meter;
      return done([]);
    });
    await refreshSources([B], cacheOf(), deps);
    expect(meter).toBeDefined();
  });

  it("課題があとのページを残して止まったら、取れた分を統合し、時刻を進めず、コメントを読まない", async () => {
    const { deps, commentCalls } = depsOf(stopAfter([task("b9", "github")], false));
    const { cache, outcomes } = await refreshSources([B], cacheOf(), deps);
    const entry = entryOf(cache, B.key);
    expect(entry.fetchedAt).toBe(OLD);
    expect(entry.complete).toBe(false);
    expect(entry.tasks.map((t) => t.id)).toEqual(["b1", "b2", "b9"]);
    expect(commentCalls).toEqual([]);
    expect(outcomes[0]).toEqual({
      sourceKey: B.key,
      sourceLabel: "org/b",
      result: "incomplete",
      usage: expect.anything() as unknown,
    });
  });

  it("課題の最後の呼び出しで残り 0 なら、時刻を進め、コメントを読まず rateLimited にする", async () => {
    const before = cacheOf();
    const { deps, commentCalls } = depsOf(stopAfter([task("b9", "github")], true));
    const { cache, outcomes } = await refreshSources([B], before, deps);
    const entry = entryOf(cache, B.key);
    expect(entry.fetchedAt).toBe(NOW.toISOString());
    expect(entry.commentsSince).toBe(before.sources[B.key]?.commentsSince);
    expect(commentCalls).toEqual([]);
    expect(outcomes[0]).toMatchObject({ result: "updated", comments: "rateLimited" });
  });

  it("コメントが 429 か上限の 403 なら、位置と参照を前回のままにし、rateLimited にする", async () => {
    const before = cacheOf();
    const b1 = before.sources[B.key];
    if (b1 === undefined) throw new Error("控えがありません");
    before.sources[B.key] = {
      ...b1,
      commentsSince: "5",
      tasks: [task("b1", "github", { commentRefs: ["x"] }), task("b2", "github")],
    };
    const { deps } = depsOf(
      () => done([task("b2", "github", { updatedAt: "2026-12-05T00:00:00Z" })]),
      undefined,
      () => {
        throw new SourceFailure(createSourceError("rateLimit", "org/b", 429, undefined, 3));
      },
    );
    const { cache, outcomes } = await refreshSources([B], before, deps);
    const entry = entryOf(cache, B.key);
    expect(entry.fetchedAt).toBe(NOW.toISOString());
    expect(entry.commentsSince).toBe("5");
    expect(entry.tasks.find((t) => t.id === "b1")?.commentRefs).toEqual(["x"]);
    expect(outcomes[0]).toMatchObject({ result: "updated", comments: "rateLimited" });
  });

  it("コメントが上限以外で失敗したら、今までどおり failed", async () => {
    const { deps } = depsOf(
      () => done([]),
      undefined,
      () => {
        throw new SourceFailure(createSourceError("network", "org/b"));
      },
    );
    const { outcomes } = await refreshSources([B], cacheOf(), deps);
    expect(outcomes[0]).toMatchObject({ comments: "failed" });
  });

  it("状態を呼ばなかったとき、取れた PR は null、前回から残る PR は前回のまま", async () => {
    const open = { approval: "approved", ci: "success", conflict: false } as const;
    const before = cacheOf();
    const b1 = before.sources[B.key];
    if (b1 === undefined) throw new Error("控えがありません");
    before.sources[B.key] = {
      ...b1,
      tasks: [
        task("p1", "github", { kind: "pull_request", review: open }),
        task("p2", "github", { kind: "pull_request", review: open }),
      ],
    };
    const { deps } = depsOf((_s, options) => {
      options.meter?.observe(0);
      return {
        tasks: [task("p1", "github", { kind: "pull_request" })],
        complete: true,
        next: null,
        reviews: { states: new Map(), failed: true, keepMissing: true, forget: new Set(["p1"]) },
      };
    });
    const { cache } = await refreshSources([B], before, deps);
    const reviews = Object.fromEntries(entryOf(cache, B.key).tasks.map((t) => [t.id, t.review]));
    expect(reviews).toEqual({ p1: null, p2: open });
  });
});

describe("RateLimitGate(FR-007、FR-011)", () => {
  const limited = () => {
    throw new SourceFailure(createSourceError("rateLimit", "org/b", 429, undefined, 6));
  };

  it("同じ更新の中の同じ取得元の2回目は、通信せず、登録した失敗を返す", async () => {
    const { deps, calls } = depsOf(limited);
    const gate = new RateLimitGate();
    const first = await refreshSources([B], cacheOf(), deps, gate);
    const second = await refreshSources([B, C], first.cache, deps, gate);
    expect(calls.map((c) => c.key)).toEqual([B.key, C.key]);
    expect(second.outcomes[0]).toEqual({
      sourceKey: B.key,
      sourceLabel: "org/b",
      result: "failed",
      error: { kind: "rateLimit", sourceLabel: "org/b", status: 429, waitMinutes: 6 },
      usage: expect.anything() as unknown,
    });
    expect(second.cache.sources[B.key]).toEqual(cacheOf().sources[B.key]);
  });

  it("残り 0 で止まった取得元も、返事から読めた待つ分を付けて登録する", async () => {
    const { deps, calls } = depsOf((_s, options) => {
      options.meter?.observe(0, 9);
      return { tasks: [], complete: false, next: "2" };
    });
    const gate = new RateLimitGate();
    await refreshSources([B], cacheOf(), deps, gate);
    const second = await refreshSources([B], cacheOf(), deps, gate);
    expect(calls).toHaveLength(1);
    expect(second.outcomes[0]?.error).toEqual({
      kind: "rateLimit",
      sourceLabel: "org/b",
      waitMinutes: 9,
    });
  });

  it("残り 0 で待つ分が読めないときは、待つ分を付けない", async () => {
    const { deps } = depsOf((_s, options) => {
      options.meter?.observe(0);
      return { tasks: [], complete: false, next: "2" };
    });
    const gate = new RateLimitGate();
    await refreshSources([B], cacheOf(), deps, gate);
    const second = await refreshSources([B], cacheOf(), deps, gate);
    expect(second.outcomes[0]?.error).toEqual({ kind: "rateLimit", sourceLabel: "org/b" });
  });

  it("次の更新(新しい門)では、待つ時間が残っていても呼ぶ", async () => {
    const { deps, calls } = depsOf(limited);
    await refreshSources([B], cacheOf(), deps, new RateLimitGate());
    await refreshSources([B], cacheOf(), deps, new RateLimitGate());
    expect(calls).toHaveLength(2);
  });

  it("ほかの取得元は止めない", async () => {
    const { deps, calls } = depsOf((s) => {
      if (s.key === B.key) return limited();
      return done([]);
    });
    await refreshSources([B, C], cacheOf(), deps, new RateLimitGate());
    expect(calls.map((c) => c.key)).toEqual([B.key, C.key]);
  });
});

describe("SourceOutcome.usage(FR-008、SC-005)", () => {
  const counted = (s: ResolvedSource, options: FetchOptions): FetchResult => {
    options.meter?.record("issues");
    options.meter?.record("issues");
    options.meter?.observe(4998);
    if (s.key === C.key) {
      throw new SourceFailure(createSourceError("http", "g/c", 500));
    }
    return done([]);
  };

  it("失敗した取得元でも、数えた分を持つ", async () => {
    const { deps } = depsOf(counted);
    const { outcomes } = await refreshSources([B, C], cacheOf(), deps);
    expect(outcomes[0]?.usage.byKind.issues).toBe(2);
    expect(outcomes[1]?.result).toBe("failed");
    expect(outcomes[1]?.usage).toEqual({
      total: 2,
      byKind: { issues: 2, reviews: 0, comments: 0 },
      remaining: 4998,
    });
  });

  it("環境変数がない取得元は「呼び出し 0 回」になる", async () => {
    const { deps } = depsOf(counted, () => ({ kind: "missing", envNames: ["NO_SUCH_ENV"] }));
    const { outcomes } = await refreshSources([B], cacheOf(), deps);
    expect(usageLines(outcomes, [])).toEqual(["org/b: 呼び出し 0 回(課題 0、状態 0、コメント 0)"]);
  });

  it("同じ取得元の呼び出しの数は合計して1行になる", async () => {
    const { deps } = depsOf(counted);
    const first = await refreshSources([B], cacheOf(), deps);
    const second = await refreshSources([B, C], cacheOf(), deps);
    const lines = usageLines([...first.outcomes, ...second.outcomes], []);
    expect(lines).toEqual([
      "org/b: 呼び出し 4 回(課題 4、状態 0、コメント 0)、残り 4,998",
      "g/c: 呼び出し 2 回(課題 2、状態 0、コメント 0)、残り 4,998",
    ]);
  });
});

describe("出力チャネルの行にトークンと URL を入れない(FR-006、FR-008、spec US3 受け入れ4)", () => {
  it("トークンの値は *** に置き換わり、URL のクエリ、ユーザー情報は入らない", async () => {
    const dirty = source("backlog", "backlog:h.example/projects/A", `A ${TOKEN}`);
    const { deps } = depsOf((_s, options) => {
      options.meter?.record("issues");
      throw new SourceFailure(createSourceError("http", dirty.label, 500));
    });
    const { outcomes } = await refreshSources([dirty], cacheOf(), deps);
    const text = usageLines(outcomes, [TOKEN]).join("\n");
    expect(text).toContain("***");
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain("apiKey");
    expect(text).not.toContain("https://");
    expect(text).not.toContain("user:pass@");
  });
});

describe("案件のキーごとの取得(FR-001、FR-002、FR-005)", () => {
  const plain: ResolvedSource = { ...B, key: B.sourceId };
  const acme: ResolvedSource = { ...B, key: `ACME@${B.sourceId}` };

  it("案件のキーを lookupToken に渡し、控えを案件ごとの項目に分ける", async () => {
    const keys: (string | undefined)[] = [];
    const { deps } = depsOf(
      () => done([task("b9", "github")]),
      (_s, projectKey) => {
        keys.push(projectKey);
        return {
          kind: "token",
          token: TOKEN,
          envName: "GITHUB_TOKEN",
          baseEnvName: "GITHUB_TOKEN",
        };
      },
    );
    const empty: CacheFile = { version: 5, sources: {} };
    const first = await refreshSources([plain], empty, deps, new RateLimitGate(), undefined);
    const second = await refreshSources([acme], first.cache, deps, new RateLimitGate(), "ACME");
    expect(keys).toEqual([undefined, "ACME"]);
    expect(Object.keys(second.cache.sources).sort()).toEqual([acme.key, plain.key].sort());
  });
});

describe("新しい送り先の確かめ(FR-012〜FR-014)", () => {
  function guarded(answer: boolean, needs: (s: ResolvedSource) => boolean = () => true) {
    const asked: string[] = [];
    const base = depsOf(() => done([task("t", "github")]));
    const deps: RefreshDeps = {
      ...base.deps,
      needsConfirmation: needs,
      confirmDestination: (d) => {
        asked.push(`${d.host}|${d.envName}`);
        return Promise.resolve(answer);
      },
    };
    return { deps, asked, calls: base.calls };
  }

  it("答えが出るまで通信しない。「送る」なら取る", async () => {
    let release: (value: boolean) => void = () => undefined;
    const base = depsOf(() => done([task("t", "github")]));
    const deps: RefreshDeps = {
      ...base.deps,
      needsConfirmation: () => true,
      confirmDestination: () => new Promise<boolean>((resolve) => (release = resolve)),
    };
    const running = refreshSources([B], cacheOf(), deps);
    await Promise.resolve();
    expect(base.calls).toEqual([]);
    release(true);
    await running;
    expect(base.calls.map((c) => c.key)).toEqual([B.key]);
  });

  it("同じ組を使う3つの取得元で聞くのは1回。答えは3つに使う", async () => {
    const { deps, asked, calls } = guarded(true);
    await refreshSources([A, B, C], cacheOf(), deps);
    expect(asked).toEqual(["h.example|TMT_TOKEN"]);
    expect(calls).toHaveLength(3);
  });

  it("「送らない」は聞き直さず、通信せず、declined で通知は組ごとに1回", async () => {
    const { deps, asked, calls } = guarded(false);
    const { outcomes } = await refreshSources([A, B, C], cacheOf(), deps);
    expect(asked).toHaveLength(1);
    expect(calls).toEqual([]);
    expect(outcomes.map((o) => o.error?.kind)).toEqual(["declined", "declined", "declined"]);
    const notes = notificationsFor("案件1", outcomes);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain("A、org/b、g/c");
    expect(notes[0]).not.toContain(TOKEN);
  });

  it("確かめが要らない取得元は聞かない", async () => {
    const { deps, asked, calls } = guarded(false, () => false);
    await refreshSources([A], cacheOf(), deps);
    expect(asked).toEqual([]);
    expect(calls).toHaveLength(1);
  });

  it("253文字を超えるホストは、聞かずに「送らない」と同じ", async () => {
    const long: ResolvedSource = { ...B, host: `${"a".repeat(254)}.example` };
    const longUrl: ResolvedSource = { ...long, url: `https://${"a".repeat(254)}.example/o/r` };
    const { deps, asked, calls } = guarded(true);
    const { outcomes } = await refreshSources([longUrl], cacheOf(), deps);
    expect(asked).toEqual([]);
    expect(calls).toEqual([]);
    expect(outcomes[0]?.error?.kind).toBe("declined");
  });
});

describe("csv の取得元の更新(FR-001〜FR-004、FR-016、refresh-project-tasks/refresh-from-a-backlog-csv)", () => {
  const CSV_SOURCE: ResolvedSource = { ...A, label: "DEMO", csv: "/data/exports/demo.csv" };
  const MODIFIED = "2026-12-20T01:02:03.000Z";

  function csvDeps(): { deps: RefreshDeps; fetched: ResolvedSource[] } {
    const fetched: ResolvedSource[] = [];
    const never = (what: string) => () => {
      throw new Error(`CSV の取得元で ${what} を呼んではいけません`);
    };
    const result: CsvFetchResult = {
      tasks: [task("a2", "backlog"), task("a3", "backlog")],
      complete: true,
      next: null,
      skipped: 0,
      fileCount: 2,
      modifiedAt: MODIFIED,
    };
    const deps: RefreshDeps = {
      lookupToken: never("lookupToken"),
      needsConfirmation: never("needsConfirmation"),
      confirmDestination: never("confirmDestination"),
      fetchComments: never("fetchComments"),
      now: () => NOW,
      fetchSource: (s) => {
        fetched.push(s);
        return Promise.resolve(result);
      },
    };
    return { deps, fetched };
  }

  it("トークンの確認、送り先の確認、コメントのまとめ読みを通らず、環境変数の通知も出ない", async () => {
    const { deps, fetched } = csvDeps();
    const { outcomes } = await refreshSources([CSV_SOURCE], cacheOf(), deps);
    expect(fetched).toEqual([CSV_SOURCE]);
    expect(outcomes).toHaveLength(1);
    expect(outcomes[0]?.result).toBe("updated");
    expect(outcomes[0]?.error).toBeUndefined();
    expect(outcomes[0]?.usage.total).toBe(0);
    expect(notificationsFor("案件1", outcomes)).toEqual([]);
  });

  it("ファイルの中身に置き換え、CSV にない課題を外し、fetchedAt はファイルの更新時刻になる", async () => {
    const { deps } = csvDeps();
    const { cache } = await refreshSources([CSV_SOURCE], cacheOf(), deps);
    const entry = entryOf(cache, CSV_SOURCE.key);
    expect(entry.tasks.map((t) => t.id)).toEqual(["a2", "a3"]);
    expect(entry.fetchedAt).toBe(MODIFIED);
    expect(entry.complete).toBe(true);
    expect(entry.refetch).toBeNull();
  });

  it("呼び出し数の行は「CSV を読みました(n 件)」で、場所を含まない", async () => {
    const { deps } = csvDeps();
    const { outcomes } = await refreshSources([CSV_SOURCE], cacheOf(), deps);
    const lines = usageLines(outcomes, []);
    expect(lines).toEqual(["DEMO: CSV を読みました(2 件)"]);
    expect(lines.join("")).not.toContain("/data/exports");
  });

  function depsWith(
    csv: () => CsvFetchResult | Error,
    api?: () => FetchResult,
  ): { deps: RefreshDeps; apiCalls: string[] } {
    const apiCalls: string[] = [];
    const deps: RefreshDeps = {
      lookupToken: () => ({
        kind: "token",
        token: TOKEN,
        envName: "TMT_TOKEN",
        baseEnvName: "TMT_TOKEN",
      }),
      needsConfirmation: () => false,
      confirmDestination: () => Promise.resolve(true),
      fetchComments: () => Promise.resolve({ refs: new Map(), next: null, status: "done" }),
      now: () => NOW,
      fetchSource: (s) => {
        if (s.csv !== undefined) {
          const out = csv();
          return out instanceof Error ? Promise.reject(out) : Promise.resolve(out);
        }
        apiCalls.push(s.key);
        return Promise.resolve(api?.() ?? { tasks: [], complete: true, next: null });
      },
    };
    return { deps, apiCalls };
  }

  it.each([
    ["csvUnreadable", "CSV を読めません"],
    ["csvShape", "CSV の形が違います"],
  ] as const)(
    "%s のとき、課題と fetchedAt は前回のままで、通知は取得元の名前と文だけ",
    async (kind, sentence) => {
      const { deps } = depsWith(() => new SourceFailure(createSourceError(kind, "DEMO")));
      const before = cacheOf();
      const { cache, outcomes } = await refreshSources([CSV_SOURCE], before, deps);
      const entry = entryOf(cache, CSV_SOURCE.key);
      expect(entry).toEqual(entryOf(before, CSV_SOURCE.key));
      expect(outcomes[0]?.result).toBe("failed");
      const notes = notificationsFor("案件1", outcomes);
      expect(notes).toEqual([`案件1: DEMO: ${sentence}`]);
      expect(notes.join("")).not.toContain("/data/exports");
      expect(usageLines(outcomes, [])).toEqual([]);
    },
  );

  it("飛ばした行があれば、読めた課題で置き換えて「n 行を飛ばしました」を出す", async () => {
    const { deps } = depsWith(() => ({
      tasks: [task("a2", "backlog")],
      complete: true,
      next: null,
      skipped: 3,
      fileCount: 1,
      modifiedAt: MODIFIED,
    }));
    const { cache, outcomes } = await refreshSources([CSV_SOURCE], cacheOf(), deps);
    expect(entryOf(cache, CSV_SOURCE.key).tasks.map((t) => t.id)).toEqual(["a2"]);
    expect(notificationsFor("案件1", outcomes)).toEqual(["案件1: DEMO: CSV の 3 行を飛ばしました"]);
  });

  it("飛ばした行がなければ、通知は出ない", async () => {
    const { deps } = depsWith(() => ({
      tasks: [],
      complete: true,
      next: null,
      skipped: 0,
      fileCount: 0,
      modifiedAt: MODIFIED,
    }));
    const { outcomes } = await refreshSources([CSV_SOURCE], cacheOf(), deps);
    expect(notificationsFor("案件1", outcomes)).toEqual([]);
  });

  it("1つの案件に csv と API の取得元があり、csv が失敗しても、API の取得元は取れる", async () => {
    const { deps, apiCalls } = depsWith(
      () => new SourceFailure(createSourceError("csvUnreadable", "DEMO")),
      () => ({ tasks: [task("b9", "github")], complete: true, next: null }),
    );
    const { cache, outcomes } = await refreshSources([CSV_SOURCE, B], cacheOf(), deps);
    expect(apiCalls).toEqual([B.key]);
    expect(entryOf(cache, CSV_SOURCE.key).tasks.map((t) => t.id)).toEqual(["a1"]);
    expect(entryOf(cache, B.key).tasks.map((t) => t.id)).toContain("b9");
    expect(notificationsFor("案件1", outcomes)).toEqual(["案件1: DEMO: CSV を読めません"]);
  });
});
