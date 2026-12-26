import { describe, expect, it } from "vitest";
import type {
  CommentResult,
  CsvFetchResult,
  FetchOptions,
  FetchResult,
} from "../../src/adapters/types";
import type { TokenLookup } from "../../src/config/env";
import type { ResolvedSource } from "../../src/config/settings";
import { createSourceError, SourceFailure } from "../../src/core/errors";
import type { CacheFile, SourceCache, RefetchProgress, Service, Task } from "../../src/core/types";
import {
  notificationsForRefetch,
  refetchSources,
  type RefetchDeps,
  type RefetchTarget,
} from "../../src/extension/refetch";
import { RateLimitGate, refreshSources, usageLines } from "../../src/extension/refresh";

const SECRET = "super-secret-token";
const NOW = new Date("2026-12-22T10:00:00.000Z");
const OLD = "2026-12-01T00:00:00.000Z";
const FIRST = "2026-12-20T00:00:00.000Z";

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
const targets: RefetchTarget[] = [
  { projectName: "案件1", source: A },
  { projectName: "案件1", source: B },
  { projectName: "案件2", source: C },
];

const A_ONLY: RefetchTarget = { projectName: "案件1", source: A };
const B_ONLY: RefetchTarget = { projectName: "案件1", source: B };
const C_ONLY: RefetchTarget = { projectName: "案件2", source: C };

function task(id: string, service: Service): Task {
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
  };
}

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

type Handler = (s: ResolvedSource, options: FetchOptions) => FetchResult;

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
  lookup?: (s: ResolvedSource, projectKey?: string) => TokenLookup,
  comments: CommentHandler = noComments,
) {
  const calls: { key: string; options: FetchOptions }[] = [];
  const commentCalls: { key: string; since: string | null }[] = [];
  const deps: RefetchDeps = {
    lookupToken:
      lookup ??
      (() => ({ kind: "token", token: SECRET, envName: "TMT_TOKEN", baseEnvName: "TMT_TOKEN" })),
    needsConfirmation: () => false,
    confirmDestination: () => Promise.resolve(true),
    now: () => NOW,
    fetchComments: async (s, _token, since) => {
      commentCalls.push({ key: s.key, since });
      return comments(s, since);
    },
    fetchSource: (s, _token, options) => {
      calls.push({ key: s.key, options });
      return Promise.resolve(handler(s, options));
    },
  };
  return { deps, calls, commentCalls };
}

const done = (tasks: Task[]): FetchResult => ({ tasks, complete: true, next: null });
const stopped = (tasks: Task[], next: string): FetchResult => ({ tasks, complete: false, next });

describe("refetchSources(FR-006、FR-017)", () => {
  it("全部の取得元を、前回の時刻なしの古い順の取り方で、1つずつ順に取る", async () => {
    const { deps, calls } = depsOf(() => done([]));
    await refetchSources(targets, cacheOf(), deps);
    expect(calls.map((c) => c.key)).toEqual([A.key, B.key, C.key]);
    for (const call of calls) {
      expect(call.options).toEqual({
        since: null,
        meter: expect.anything() as unknown,
        refetch: { resume: null, stream: "issues" },
      });
    }
  });

  it("同じ取得元が複数の案件にあっても、1回だけ取る", async () => {
    const { deps, calls } = depsOf(() => done([]));
    await refetchSources([...targets, { projectName: "案件2", source: A }], cacheOf(), deps);
    expect(calls).toHaveLength(3);
  });

  it("最後まで取れたら、取れた課題だけにし、消えた課題を外して時刻と完了を更新する", async () => {
    const { deps } = depsOf((s) => done(s.key === B.key ? [task("b1", "github")] : []));
    const { cache, outcomes } = await refetchSources(targets, cacheOf(), deps);
    expect(cache.sources[B.key]).toEqual({
      fetchedAt: NOW.toISOString(),
      complete: true,
      tasks: [task("b1", "github")],
      commentsSince: null,
      refetch: null,
    });
    expect(cache.sources[A.key]?.tasks).toEqual([]);
    expect(outcomes.map((o) => o.result)).toEqual(["updated", "updated", "updated"]);
  });

  it("失敗した取得元は前回のまま残し、他の取得元は取り直す", async () => {
    const { deps } = depsOf((s) => {
      if (s.key === B.key) throw new SourceFailure(createSourceError("auth", "org/b", 401));
      return done([]);
    });
    const before = cacheOf();
    const { cache, outcomes } = await refetchSources(targets, before, deps);
    expect(cache.sources[B.key]).toEqual(before.sources[B.key]);
    expect(cache.sources[C.key]?.tasks).toEqual([]);
    expect(outcomes[1]).toMatchObject({ result: "failed", projectName: "案件1" });
    expect(outcomes[1]?.error).toEqual({ kind: "auth", sourceLabel: "org/b", status: 401 });
  });

  it("トークンがない取得元は、通信せずに前回のまま残す", async () => {
    const { deps, calls } = depsOf(
      () => done([]),
      (s) =>
        s.key === A.key
          ? { kind: "missing", envNames: ["TMT_X"] }
          : { kind: "token", token: SECRET, envName: "TMT_TOKEN", baseEnvName: "TMT_TOKEN" },
    );
    const before = cacheOf();
    const { cache, outcomes } = await refetchSources([A_ONLY], before, deps);
    expect(calls).toHaveLength(0);
    expect(cache.sources[A.key]).toEqual(before.sources[A.key]);
    expect(outcomes[0]?.error?.kind).toBe("missingToken");
  });

  it("取りきれなかった取得元は、取れた分を上書きし、残りは前回のまま残し、続きを覚える", async () => {
    const { deps } = depsOf(() => stopped([task("b1", "github")], "19"));
    const { cache, outcomes } = await refetchSources([B_ONLY], cacheOf(), deps);
    expect(cache.sources[B.key]).toEqual({
      fetchedAt: OLD,
      complete: false,
      tasks: [task("b1", "github"), task("b2", "github")],
      commentsSince: null,
      refetch: { startedAt: NOW.toISOString(), stream: "issues", next: "19", seenIds: ["b1"] },
    });
    expect(outcomes[0]?.result).toBe("incomplete");
  });

  it("続きがあれば、覚えた位置から始め、最後まで取れたら外すべき課題を外して続きを消す", async () => {
    const mid = cacheOf();
    mid.sources[B.key] = {
      fetchedAt: OLD,
      complete: false,
      tasks: [task("b1", "github"), task("b2", "github"), task("b3", "github")],
      commentsSince: null,
      refetch: { startedAt: FIRST, stream: "issues", next: "19", seenIds: ["b1"] },
    };
    const { deps, calls } = depsOf(() => done([task("b3", "github")]));
    const { cache } = await refetchSources([B_ONLY], mid, deps);
    expect(calls[0]?.options).toEqual({
      since: null,
      meter: expect.anything() as unknown,
      refetch: { resume: "19", stream: "issues" },
    });
    // b2 はどの回でも取れなかったので外れる。時刻は1回目を始めた時刻にする
    expect(cache.sources[B.key]).toEqual({
      fetchedAt: FIRST,
      complete: true,
      tasks: [task("b1", "github"), task("b3", "github")],
      commentsSince: null,
      refetch: null,
    });
  });

  it("続きの途中でまた上限に届いたら、1回目の時刻を保ち、seenIds を足す", async () => {
    const mid = cacheOf();
    mid.sources[B.key] = {
      fetchedAt: OLD,
      complete: false,
      tasks: [task("b1", "github"), task("b2", "github")],
      commentsSince: null,
      refetch: { startedAt: FIRST, stream: "issues", next: "19", seenIds: ["b1"] },
    };
    const { deps } = depsOf(() => stopped([task("b2", "github")], "38"));
    const { cache } = await refetchSources([B_ONLY], mid, deps);
    expect(cache.sources[B.key]?.refetch).toEqual({
      startedAt: FIRST,
      stream: "issues",
      next: "38",
      seenIds: ["b1", "b2"],
    });
  });

  it("続きの途中で更新しても、更新だけが行われ、続きの位置は変わらない", async () => {
    const mid = cacheOf();
    const progress: RefetchProgress = {
      startedAt: FIRST,
      stream: "issues",
      next: "19",
      seenIds: ["b1"],
    };
    mid.sources[B.key] = {
      fetchedAt: OLD,
      complete: false,
      tasks: [],
      commentsSince: null,
      refetch: progress,
    };
    const { cache } = await refreshSources([B], mid, {
      lookupToken: () => ({
        kind: "token",
        token: SECRET,
        envName: "TMT_TOKEN",
        baseEnvName: "TMT_TOKEN",
      }),
      needsConfirmation: () => false,
      confirmDestination: () => Promise.resolve(true),
      now: () => NOW,
      fetchSource: () => Promise.resolve(done([task("b9", "github")])),
      fetchComments: (_s, _t, since) =>
        Promise.resolve({ refs: new Map(), next: since, status: "done" }),
    });
    expect(cache.sources[B.key]?.refetch).toEqual(progress);
  });
});

describe("GitLab の続き(stream、FR-006)", () => {
  const mr = (id: string): Task => ({ ...task(id, "gitlab"), kind: "merge_request" });

  it("マージリクエストの途中で止まったら、続きに stream と next を保存する", async () => {
    const { deps } = depsOf(() => ({
      tasks: [task("c1", "gitlab"), mr("c!1")],
      complete: false,
      next: "3",
      stream: "merge_requests",
    }));
    const { cache, outcomes } = await refetchSources([C_ONLY], cacheOf(), deps);
    expect(cache.sources[C.key]?.refetch).toEqual({
      startedAt: NOW.toISOString(),
      stream: "merge_requests",
      next: "3",
      seenIds: ["c1", "c!1"],
    });
    expect(outcomes[0]?.result).toBe("incomplete");
  });

  it("2回目は保存した stream と next から続け、同じタスクを取り直さずに最後まで取る", async () => {
    const mid = cacheOf();
    mid.sources[C.key] = {
      fetchedAt: OLD,
      complete: false,
      tasks: [task("c1", "gitlab"), mr("c!1"), mr("c!gone")],
      commentsSince: null,
      refetch: { startedAt: FIRST, stream: "merge_requests", next: "3", seenIds: ["c1", "c!1"] },
    };
    const { deps, calls } = depsOf(() => done([mr("c!2")]));
    const { cache } = await refetchSources([C_ONLY], mid, deps);
    expect(calls[0]?.options).toEqual({
      since: null,
      meter: expect.anything() as unknown,
      refetch: { resume: "3", stream: "merge_requests" },
    });
    // 元で消えた c!gone だけが外れる。1回目に取った c1 と c!1 は残る
    expect(cache.sources[C.key]).toEqual({
      fetchedAt: FIRST,
      complete: true,
      tasks: [task("c1", "gitlab"), mr("c!1"), mr("c!2")],
      commentsSince: null,
      refetch: null,
    });
  });

  it("課題だけで上限に届いたら、続きはマージリクエストの先頭になる", async () => {
    const { deps } = depsOf(() => ({
      tasks: [task("c1", "gitlab")],
      complete: false,
      next: "1",
      stream: "merge_requests",
    }));
    const { cache } = await refetchSources([C_ONLY], cacheOf(), deps);
    expect(cache.sources[C.key]?.refetch?.stream).toBe("merge_requests");
    expect(cache.sources[C.key]?.refetch?.next).toBe("1");
  });

  it("失敗した回は、保存済みのタスクと続きを前回のまま残す", async () => {
    const mid = cacheOf();
    const entry = {
      fetchedAt: OLD,
      complete: false,
      tasks: [task("c1", "gitlab"), mr("c!1")],
      commentsSince: null,
      refetch: {
        startedAt: FIRST,
        stream: "merge_requests" as const,
        next: "3",
        seenIds: ["c1", "c!1"],
      },
    };
    mid.sources[C.key] = entry;
    const { deps } = depsOf(() => {
      throw new SourceFailure(createSourceError("http", "g/c", 500));
    });
    const { cache, outcomes } = await refetchSources([C_ONLY], mid, deps);
    expect(cache.sources[C.key]).toEqual(entry);
    expect(outcomes[0]?.result).toBe("failed");
  });
});

describe("refetchSources のコメント(FR-005)", () => {
  const reads =
    (refs: [string, string[]][], next: string, status: "done" | "partial" = "done") =>
    (): CommentResult => ({ refs: new Map(refs), next, status });

  function withComments(): CacheFile {
    const cache = cacheOf();
    cache.sources[B.key] = {
      ...entryOf(cache, B.key),
      commentsSince: "old-pos",
      tasks: [task("b1", "github"), task("b2", "github")].map((t) => ({
        ...t,
        commentRefs: ["x:old"],
      })),
    };
    return cache;
  }

  it("1回目が成功したら、commentsSince を null から読み、commentRefs を空に戻して置き換える", async () => {
    const { deps, commentCalls } = depsOf(
      () => done([task("b1", "github"), task("b2", "github")]),
      undefined,
      reads([["b1", ["x:new"]]], "new-pos"),
    );
    const { cache } = await refetchSources([B_ONLY], withComments(), deps);
    expect(commentCalls).toEqual([{ key: B.key, since: null }]);
    const entry = cache.sources[B.key];
    expect(entry?.commentsSince).toBe("new-pos");
    expect(entry?.tasks.find((t) => t.id === "b1")?.commentRefs).toEqual(["x:new"]);
    expect(entry?.tasks.find((t) => t.id === "b2")?.commentRefs).toEqual([]);
  });

  it("1回目のコメントが失敗したときは、commentsSince も commentRefs も前のまま", async () => {
    const { deps } = depsOf(
      () => done([task("b1", "github"), task("b2", "github")]),
      undefined,
      () => {
        throw new SourceFailure(createSourceError("network", "org/b"));
      },
    );
    const { cache, outcomes } = await refetchSources([B_ONLY], withComments(), deps);
    const entry = cache.sources[B.key];
    expect(entry?.commentsSince).toBe("old-pos");
    expect(entry?.tasks.map((t) => t.commentRefs)).toEqual([["x:old"], ["x:old"]]);
    expect(outcomes[0]?.comments).toBe("failed");
    expect(outcomes[0]?.result).toBe("updated");
  });

  it("課題が失敗した取得元では、コメントを読まず、前のまま", async () => {
    const { deps, commentCalls } = depsOf(() => {
      throw new SourceFailure(createSourceError("auth", "org/b", 401));
    });
    const before = withComments();
    const { cache } = await refetchSources([B_ONLY], before, deps);
    expect(commentCalls).toEqual([]);
    expect(cache.sources[B.key]).toEqual(before.sources[B.key]);
  });

  it("途中で止まった1回目でも、commentRefs は空のままにならず、読めた分が入る(partial)", async () => {
    const { deps } = depsOf(
      () => stopped([task("b1", "github")], "3"),
      undefined,
      reads([["b1", ["x:new"]]], "pos-1", "partial"),
    );
    const { cache, outcomes } = await refetchSources([B_ONLY], withComments(), deps);
    const entry = cache.sources[B.key];
    expect(entry?.refetch?.next).toBe("3");
    expect(entry?.commentsSince).toBe("pos-1");
    expect(entry?.tasks.find((t) => t.id === "b1")?.commentRefs).toEqual(["x:new"]);
    expect(outcomes[0]?.comments).toBe("partial");
    expect(outcomes[0]?.result).toBe("incomplete");
  });

  it("2回目以降は、空に戻さず commentsSince から読み、足す", async () => {
    const first = depsOf(
      () => stopped([task("b1", "github")], "3"),
      undefined,
      reads([["b1", ["x:new"]]], "pos-1"),
    );
    const round1 = await refetchSources([B_ONLY], withComments(), first.deps);
    const second = depsOf(
      () => done([task("b2", "github")]),
      undefined,
      reads([["b1", ["x:more"]]], "pos-2"),
    );
    const { cache } = await refetchSources([B_ONLY], round1.cache, second.deps);
    expect(second.commentCalls).toEqual([{ key: B.key, since: "pos-1" }]);
    const entry = cache.sources[B.key];
    expect(entry?.commentsSince).toBe("pos-2");
    expect(entry?.tasks.find((t) => t.id === "b1")?.commentRefs).toEqual(["x:new", "x:more"]);
  });

  it("最終回で課題を外しても、残ったタスクの commentRefs は消さない", async () => {
    const before = withComments();
    before.sources[B.key] = {
      ...entryOf(before, B.key),
      refetch: { startedAt: FIRST, next: "2", stream: "issues", seenIds: [] },
    };
    const { deps } = depsOf(() => done([task("b1", "github")]));
    const { cache } = await refetchSources([B_ONLY], before, deps);
    const entry = cache.sources[B.key];
    expect(entry?.tasks.map((t) => t.id)).toEqual(["b1"]);
    expect(entry?.tasks[0]?.commentRefs).toEqual(["x:old"]);
  });

  it("コメントが指す課題がまだ控えにないときは、その参照を足さない(R-06)", async () => {
    const { deps } = depsOf(
      () => stopped([task("b1", "github")], "3"),
      undefined,
      reads([["b9", ["x:new"]]], "pos-1"),
    );
    const { cache } = await refetchSources([B_ONLY], cacheOf(), deps);
    expect(cache.sources[B.key]?.tasks.map((t) => t.id).sort()).toEqual(["b1", "b2"]);
    expect(cache.sources[B.key]?.tasks.every((t) => t.commentRefs.length === 0)).toBe(true);
  });
});

describe("notificationsForRefetch(FR-014、FR-017)", () => {
  it("失敗は理由ともう一度選ぶこと、取りきれなかった取得元はまだあることを伝える。URL とトークンは入れない", async () => {
    const { deps } = depsOf((s) => {
      if (s.key === A.key) {
        throw new SourceFailure(createSourceError("rateLimit", "A", 429));
      }
      if (s.key === B.key) return stopped([], "19");
      return done([]);
    });
    const { outcomes } = await refetchSources(targets, cacheOf(), deps);
    const notes = notificationsForRefetch(outcomes);
    expect(notes).toHaveLength(2);
    expect(notes[0]).toContain("案件1");
    expect(notes[0]).toContain("A");
    expect(notes[0]).toContain("429");
    expect(notes[0]).toContain("もう一度、全部取り直すを押してください");
    expect(notes[1]).toContain("まだあります。もう一度、全部取り直すを押してください");
    for (const note of notes) {
      expect(note).not.toContain(SECRET);
      expect(note).not.toContain("https://");
    }
  });

  it("確認の通知は出さない。全部取れたら通知は0件", async () => {
    const { deps } = depsOf(() => done([]));
    const { outcomes } = await refetchSources(targets, cacheOf(), deps);
    expect(notificationsForRefetch(outcomes)).toEqual([]);
  });
});

describe("全部取り直しでの PR/MR の状態の読み直し(FR-009、FR-012、FR-016)", () => {
  const before = { approval: "none", ci: "running", conflict: false } as const;
  const after = { approval: "approved", ci: "success", conflict: false } as const;
  const pr = (id: string): Task => ({
    ...task(id, "github"),
    kind: "pull_request",
    review: before,
  });
  const cacheWithPr = (): CacheFile => ({
    version: 5,
    sources: {
      [B.key]: {
        fetchedAt: OLD,
        complete: true,
        tasks: [pr("b1"), pr("b2")],
        commentsSince: null,
        refetch: null,
      },
    },
  });

  it("取り直しでも読み直し、前回の札が残らない", async () => {
    const { deps } = depsOf(() => ({
      ...done([pr("b1"), pr("b2")]),
      reviews: { states: new Map([["b1", after]]), failed: false },
    }));
    const { cache, outcomes } = await refetchSources([B_ONLY], cacheWithPr(), deps);
    expect(entryOf(cache, B.key).tasks.map((t) => t.review)).toEqual([after, null]);
    expect(outcomes[0]?.reviewFailed).toBeUndefined();
  });

  it("状態の取得だけが失敗しても、課題は成功のまま残り、reviewFailed が立つ", async () => {
    const { deps } = depsOf(() => ({
      ...done([pr("b1"), pr("b2")]),
      reviews: { states: null, failed: true },
    }));
    const { cache, outcomes } = await refetchSources([B_ONLY], cacheWithPr(), deps);
    const entry = entryOf(cache, B.key);
    expect(entry.complete).toBe(true);
    expect(entry.refetch).toBeNull();
    expect(entry.tasks.map((t) => t.review)).toEqual([null, null]);
    expect(outcomes[0]).toMatchObject({ result: "updated", reviewFailed: true });
  });

  it("取得元ごと失敗したら、課題は前のままで、開いている PR の札は「不明」(review は null)", async () => {
    const { deps } = depsOf(() => {
      throw new SourceFailure(createSourceError("auth", B.label, 401));
    });
    const { cache } = await refetchSources([B_ONLY], cacheWithPr(), deps);
    const entry = entryOf(cache, B.key);
    expect(entry.tasks.map((t) => t.id)).toEqual(["b1", "b2"]);
    expect(entry.fetchedAt).toBe(OLD);
    expect(entry.tasks.map((t) => t.review)).toEqual([null, null]);
  });

  it("途中で止まる回でも、keepMissing なら、今回読んでいない PR の前の値を残す", async () => {
    const { deps } = depsOf(() => ({
      ...stopped([pr("b1")], "3"),
      reviews: { states: new Map([["b1", after]]), failed: true, keepMissing: true },
    }));
    const { cache } = await refetchSources([B_ONLY], cacheWithPr(), deps);
    expect(entryOf(cache, B.key).tasks.map((t) => t.review)).toEqual([after, before]);
  });
});

describe("refetchSources の呼び出しの上限(FR-002、FR-003、FR-006)", () => {
  it("最初の呼び出しから断られた取得元は前回のまま、待つ分が入り、他は新しくなる", async () => {
    const { deps } = depsOf((s) => {
      if (s.key === B.key) {
        throw new SourceFailure(createSourceError("rateLimit", "org/b", 403, undefined, 3));
      }
      return done([task("c9", "gitlab")]);
    });
    const before = cacheOf();
    const { cache, outcomes } = await refetchSources([B_ONLY, C_ONLY], before, deps);
    expect(cache.sources[B.key]).toEqual(before.sources[B.key]);
    expect(cache.sources[C.key]?.fetchedAt).toBe(NOW.toISOString());
    expect(outcomes[0]?.error).toEqual({
      kind: "rateLimit",
      sourceLabel: "org/b",
      status: 403,
      waitMinutes: 3,
    });
  });
});

describe("全部取り直しの上限(FR-003、FR-004、User Story 2 の受け入れ5)", () => {
  it("残り 0 で止まったら、取れた分を上書きし、残りは前回のまま、コメントは読まず、続きから再開する", async () => {
    const first = depsOf((_s, options) => {
      options.meter?.observe(0);
      return stopped([task("b1", "github")], "19");
    });
    const one = await refetchSources([B_ONLY], cacheOf(), first.deps);
    const entry = entryOf(one.cache, B.key);
    expect(entry.tasks.map((t) => t.id)).toEqual(["b1", "b2"]);
    expect(entry.refetch).toEqual({
      startedAt: NOW.toISOString(),
      stream: "issues",
      next: "19",
      seenIds: ["b1"],
    });
    expect(entry.fetchedAt).toBe(OLD);
    expect(first.commentCalls).toEqual([]);
    expect(one.outcomes[0]?.result).toBe("incomplete");

    const second = depsOf(() => done([task("b2", "github")]));
    await refetchSources([B_ONLY], one.cache, second.deps);
    expect(second.calls[0]?.options.refetch).toEqual({ resume: "19", stream: "issues" });
  });

  it("残り 0 で止まって待つ分が読めたら、登録と結果に付ける", async () => {
    const { deps } = depsOf((_s, options) => {
      options.meter?.observe(0, 8);
      return stopped([task("b1", "github")], "19");
    });
    const gate = new RateLimitGate();
    const one = await refetchSources([B_ONLY], cacheOf(), deps, gate);
    expect(one.outcomes[0]).toMatchObject({ result: "incomplete", waitMinutes: 8 });
    const two = await refetchSources([B_ONLY], one.cache, deps, gate);
    expect(two.outcomes[0]?.error).toEqual({
      kind: "rateLimit",
      sourceLabel: "org/b",
      waitMinutes: 8,
    });
  });

  it("最後の呼び出しで残り 0 なら、取りきれたとして時刻を進め、コメントは rateLimited", async () => {
    const { deps, commentCalls } = depsOf((_s, options) => {
      options.meter?.observe(0);
      return done([task("b1", "github")]);
    });
    const { cache, outcomes } = await refetchSources([B_ONLY], cacheOf(), deps);
    expect(entryOf(cache, B.key).fetchedAt).toBe(NOW.toISOString());
    expect(commentCalls).toEqual([]);
    expect(outcomes[0]).toMatchObject({ result: "updated", comments: "rateLimited" });
  });

  it("429 は前回のまま、待つ分が入る", async () => {
    const { deps } = depsOf(() => {
      throw new SourceFailure(createSourceError("rateLimit", "org/b", 429, undefined, 4));
    });
    const before = cacheOf();
    const { cache, outcomes } = await refetchSources([B_ONLY], before, deps);
    expect(cache.sources[B.key]).toEqual(before.sources[B.key]);
    expect(outcomes[0]?.error).toMatchObject({ kind: "rateLimit", waitMinutes: 4 });
  });
});

describe("RateLimitGate の全部取り直し(FR-011)", () => {
  it("同じ門で、同じ取得元の2回目は通信しない", async () => {
    const { deps, calls } = depsOf(() => {
      throw new SourceFailure(createSourceError("rateLimit", "org/b", 429));
    });
    const gate = new RateLimitGate();
    await refetchSources([B_ONLY], cacheOf(), deps, gate);
    const second = await refetchSources([B_ONLY], cacheOf(), deps, gate);
    expect(calls).toHaveLength(1);
    expect(second.outcomes[0]?.error?.kind).toBe("rateLimit");
  });
});

describe("全部取り直しの SourceOutcome.usage(FR-008、SC-005)", () => {
  it("失敗した取得元でも数えた分を持ち、環境変数がない取得元は 0 回", async () => {
    const { deps } = depsOf(
      (s, options) => {
        options.meter?.record("issues");
        options.meter?.observe(10);
        if (s.key === B.key) throw new SourceFailure(createSourceError("http", "org/b", 500));
        return done([]);
      },
      (s) =>
        s.key === C.key
          ? { kind: "missing", envNames: ["NO_ENV"] }
          : { kind: "token", token: SECRET, envName: "TMT_TOKEN", baseEnvName: "TMT_TOKEN" },
    );
    const { outcomes } = await refetchSources(targets, cacheOf(), deps);
    expect(outcomes[0]?.usage.total).toBe(1);
    expect(outcomes[1]?.result).toBe("failed");
    expect(outcomes[1]?.usage).toEqual({
      total: 1,
      byKind: { issues: 1, reviews: 0, comments: 0 },
      remaining: 10,
    });
    expect(outcomes[2]?.usage.total).toBe(0);
  });

  it("同じ取得元を共有する案件は、1回だけ取るので1行になる", async () => {
    const { deps } = depsOf((_s, options) => {
      options.meter?.record("issues");
      return done([]);
    });
    const { outcomes } = await refetchSources(
      [...targets, { projectName: "案件2", source: A }],
      cacheOf(),
      deps,
    );
    expect(usageLines(outcomes, [SECRET])).toHaveLength(3);
  });
});

describe("案件のキーごとの取り直し(FR-001、FR-005)", () => {
  it("各取得元の案件のキーを lookupToken に渡し、案件ごとに1回取る", async () => {
    const keys: (string | undefined)[] = [];
    const acme: ResolvedSource = { ...B, key: `ACME@${B.sourceId}` };
    const plain: ResolvedSource = { ...B, key: B.sourceId };
    const { deps, calls } = depsOf(
      () => done([]),
      (_s, projectKey) => {
        keys.push(projectKey);
        return {
          kind: "token",
          token: SECRET,
          envName: "GITHUB_TOKEN",
          baseEnvName: "GITHUB_TOKEN",
        };
      },
    );
    await refetchSources(
      [
        { projectName: "P1", source: plain },
        { projectName: "P2", source: acme, projectKey: "ACME" },
      ],
      { version: 5, sources: {} },
      deps,
    );
    expect(keys).toEqual([undefined, "ACME"]);
    expect(calls.map((c) => c.key)).toEqual([plain.key, acme.key]);
  });
});

describe("全部取り直しの新しい送り先の確かめ(FR-012〜FR-014)", () => {
  it("同じ組は1回だけ聞き、「送らない」は通信せず通知は1回", async () => {
    const asked: string[] = [];
    const base = depsOf(() => done([task("t", "github")]));
    const deps: RefetchDeps = {
      ...base.deps,
      needsConfirmation: () => true,
      confirmDestination: (d) => {
        asked.push(`${d.host}|${d.envName}`);
        return Promise.resolve(false);
      },
    };
    const { outcomes } = await refetchSources(targets, { version: 5, sources: {} }, deps);
    expect(asked).toEqual(["h.example|TMT_TOKEN"]);
    expect(base.calls).toEqual([]);
    expect(outcomes.map((o) => o.error?.kind)).toEqual(["declined", "declined", "declined"]);
    const notes = notificationsForRefetch(outcomes);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain("A、org/b、g/c");
  });

  it("「送る」なら3つとも取る", async () => {
    const asked: string[] = [];
    const base = depsOf(() => done([task("t", "github")]));
    const deps: RefetchDeps = {
      ...base.deps,
      needsConfirmation: () => true,
      confirmDestination: (d) => {
        asked.push(d.host);
        return Promise.resolve(true);
      },
    };
    await refetchSources(targets, { version: 5, sources: {} }, deps);
    expect(asked).toHaveLength(1);
    expect(base.calls).toHaveLength(3);
  });
});

describe("csv の取得元の全部取り直し(refetch-all-tasks/refetch-every-task)", () => {
  const CSV_SOURCE: ResolvedSource = { ...A, label: "DEMO", csv: "/data/exports/demo.csv" };
  const MODIFIED = "2026-12-20T01:02:03.000Z";

  function csvDeps(): { deps: RefetchDeps; fetched: FetchOptions[] } {
    const fetched: FetchOptions[] = [];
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
    const deps: RefetchDeps = {
      lookupToken: never("lookupToken"),
      needsConfirmation: never("needsConfirmation"),
      confirmDestination: never("confirmDestination"),
      fetchComments: never("fetchComments"),
      now: () => NOW,
      fetchSource: (_s, _token, options) => {
        fetched.push(options);
        return Promise.resolve(result);
      },
    };
    return { deps, fetched };
  }

  it("トークンも確認もコメントも通らず、ファイルの中身に置き換え、CSV にない課題を外す", async () => {
    const { deps, fetched } = csvDeps();
    const { cache, outcomes } = await refetchSources(
      [{ projectName: "案件1", source: CSV_SOURCE }],
      cacheOf(),
      deps,
    );
    expect(fetched).toHaveLength(1);
    const entry = entryOf(cache, CSV_SOURCE.key);
    expect(entry.tasks.map((t) => t.id)).toEqual(["a2", "a3"]);
    expect(entry.fetchedAt).toBe(MODIFIED);
    expect(entry.refetch).toBeNull();
    expect(outcomes[0]?.result).toBe("updated");
    expect(notificationsForRefetch(outcomes)).toEqual([]);
    expect(usageLines(outcomes, [])).toEqual(["DEMO: CSV を読みました(2 件)"]);
  });
});
