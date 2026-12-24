import { describe, expect, it } from "vitest";
import type { FetchOptions, FetchResult } from "../../src/adapters/types";
import type { TokenLookup } from "../../src/config/env";
import type { ResolvedSource } from "../../src/config/settings";
import { createSourceError, SourceFailure } from "../../src/core/errors";
import type { CacheFile, RefetchProgress, Service, Task } from "../../src/core/types";
import {
  notificationsForRefetch,
  refetchSources,
  type RefetchDeps,
  type RefetchTarget,
} from "../../src/extension/refetch";
import { refreshSources } from "../../src/extension/refresh";

const SECRET = "super-secret-token";
const NOW = new Date("2026-12-22T10:00:00.000Z");
const OLD = "2026-12-01T00:00:00.000Z";
const FIRST = "2026-12-20T00:00:00.000Z";

function source(service: Service, key: string, label: string): ResolvedSource {
  return { key, service, host: "h.example", url: `https://h.example/${label}`, label };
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
    updatedAt: "2026-12-01T00:00:00Z",
  };
}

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

type Handler = (s: ResolvedSource, options: FetchOptions) => FetchResult;

function depsOf(handler: Handler, lookup?: (s: ResolvedSource) => TokenLookup) {
  const calls: { key: string; options: FetchOptions }[] = [];
  const deps: RefetchDeps = {
    lookupToken: lookup ?? (() => ({ kind: "token", token: SECRET })),
    now: () => NOW,
    fetchSource: (s, _token, options) => {
      calls.push({ key: s.key, options });
      return Promise.resolve(handler(s, options));
    },
  };
  return { deps, calls };
}

const done = (tasks: Task[]): FetchResult => ({ tasks, complete: true, next: null });
const stopped = (tasks: Task[], next: string): FetchResult => ({ tasks, complete: false, next });

describe("refetchSources(FR-006、FR-017)", () => {
  it("全部の取得元を、前回の時刻なしの古い順の取り方で、1つずつ順に取る", async () => {
    const { deps, calls } = depsOf(() => done([]));
    await refetchSources(targets, cacheOf(), deps);
    expect(calls.map((c) => c.key)).toEqual([A.key, B.key, C.key]);
    for (const call of calls) {
      expect(call.options).toEqual({ since: null, refetch: { resume: null, stream: "issues" } });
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
        s.key === A.key ? { kind: "missing", envName: "TMT_X" } : { kind: "token", token: SECRET },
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
      refetch: { startedAt: FIRST, stream: "issues", next: "19", seenIds: ["b1"] },
    };
    const { deps, calls } = depsOf(() => done([task("b3", "github")]));
    const { cache } = await refetchSources([B_ONLY], mid, deps);
    expect(calls[0]?.options).toEqual({ since: null, refetch: { resume: "19", stream: "issues" } });
    // b2 はどの回でも取れなかったので外れる。時刻は1回目を始めた時刻にする
    expect(cache.sources[B.key]).toEqual({
      fetchedAt: FIRST,
      complete: true,
      tasks: [task("b1", "github"), task("b3", "github")],
      refetch: null,
    });
  });

  it("続きの途中でまた上限に届いたら、1回目の時刻を保ち、seenIds を足す", async () => {
    const mid = cacheOf();
    mid.sources[B.key] = {
      fetchedAt: OLD,
      complete: false,
      tasks: [task("b1", "github"), task("b2", "github")],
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
    mid.sources[B.key] = { fetchedAt: OLD, complete: false, tasks: [], refetch: progress };
    const { cache } = await refreshSources([B], mid, {
      lookupToken: () => ({ kind: "token", token: SECRET }),
      now: () => NOW,
      fetchSource: () => Promise.resolve(done([task("b9", "github")])),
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
      refetch: { startedAt: FIRST, stream: "merge_requests", next: "3", seenIds: ["c1", "c!1"] },
    };
    const { deps, calls } = depsOf(() => done([mr("c!2")]));
    const { cache } = await refetchSources([C_ONLY], mid, deps);
    expect(calls[0]?.options).toEqual({
      since: null,
      refetch: { resume: "3", stream: "merge_requests" },
    });
    // 元で消えた c!gone だけが外れる。1回目に取った c1 と c!1 は残る
    expect(cache.sources[C.key]).toEqual({
      fetchedAt: FIRST,
      complete: true,
      tasks: [task("c1", "gitlab"), mr("c!1"), mr("c!2")],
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
