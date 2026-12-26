import { describe, expect, it } from "vitest";
import {
  applyFilter,
  buildState,
  initialFilter,
  lastRefreshed,
  sourcesInScope,
  visibleSources,
} from "../../src/core/view-state";
import type { SourceInfo } from "../../src/core/view-state";
import type { CacheFile, Service, Task } from "../../src/core/types";

function task(id: string, service: Service, over: Partial<Task> = {}): Task {
  return {
    id,
    kind: "issue",
    service,
    title: `題名 ${id}`,
    status: "未対応",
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

const sources: SourceInfo[] = [
  { key: "backlog:b.example/PROJ_A", service: "backlog", label: "PROJ_A" },
  { key: "github:github.com/org/front", service: "github", label: "org/front" },
  { key: "github:github.com/org/api", service: "github", label: "org/api" },
  { key: "gitlab:gitlab.com/g/p", service: "gitlab", label: "g/p" },
];

const cache: CacheFile = {
  version: 5,
  sources: {
    "backlog:b.example/PROJ_A": {
      fetchedAt: "2026-12-03T00:00:00Z",
      complete: true,
      tasks: [task("b1", "backlog", { due: "2026-12-20" })],
      commentsSince: null,
      refetch: null,
    },
    "github:github.com/org/front": {
      fetchedAt: "2026-12-01T00:00:00Z",
      complete: true,
      tasks: [task("g1", "github", { due: "2026-12-10" }), task("g2", "github", { closed: true })],
      commentsSince: null,
      refetch: null,
    },
    "gitlab:gitlab.com/g/p": {
      fetchedAt: "2026-12-02T00:00:00Z",
      complete: true,
      tasks: [task("l1", "gitlab", { due: "2026-12-15" })],
      commentsSince: null,
      refetch: null,
    },
  },
};

describe("buildState", () => {
  const state = buildState("案件A", { kind: "project" }, sources, cache, false);

  it("全サービスの課題を、決まった並び順で混ぜる", () => {
    expect(state.tasks.map((t) => t.id)).toEqual(["g1", "l1", "b1", "g2"]);
  });

  it("課題に url を含めず、取得元の名前を付ける", () => {
    const first = state.tasks[0];
    expect(first).toBeDefined();
    expect(first).not.toHaveProperty("url");
    expect(first?.kind).toBe("issue");
    expect(first?.sourceLabel).toBe("org/front");
    expect(first?.sourceKey).toBe("github:github.com/org/front");
  });

  it("課題に closedAt(完了日)を含める。なければ null(FR-006)", () => {
    const withDone = buildState(
      "案件A",
      { kind: "project" },
      sources,
      {
        version: 5,
        sources: {
          "github:github.com/org/front": {
            fetchedAt: "2026-12-01T00:00:00Z",
            complete: true,
            tasks: [
              task("g1", "github", { closed: true, closedAt: "2026-12-10" }),
              task("g2", "github"),
            ],
            commentsSince: null,
            refetch: null,
          },
        },
      },
      false,
    );
    expect(Object.fromEntries(withDone.tasks.map((t) => [t.id, t.closedAt]))).toEqual({
      g1: "2026-12-10",
      g2: null,
    });
  });

  it("取得元ごとの最終更新を持ち、一度も取っていなければ null", () => {
    expect(state.sources.map((s) => [s.sourceKey, s.fetchedAt, s.service])).toEqual([
      ["backlog:b.example/PROJ_A", "2026-12-03T00:00:00Z", "backlog"],
      ["github:github.com/org/front", "2026-12-01T00:00:00Z", "github"],
      ["github:github.com/org/api", null, "github"],
      ["gitlab:gitlab.com/g/p", "2026-12-02T00:00:00Z", "gitlab"],
    ]);
    expect(state.sources.every((s) => s.error === null)).toBe(true);
  });

  it("案件名、範囲、更新中かをそのまま持つ", () => {
    const refreshing = buildState("案件B", { kind: "project" }, [], emptyCache(), true);
    expect(refreshing).toMatchObject({
      type: "state",
      projectName: "案件B",
      scope: { kind: "project" },
      tasks: [],
      sources: [],
      refreshing: true,
    });
  });
});

function emptyCache(): CacheFile {
  return { version: 5, sources: {} };
}

describe("範囲の絞り込み", () => {
  const state = buildState("案件A", { kind: "project" }, sources, cache, false);

  it("案件の範囲は、取得元のあるサービスを全部見せる", () => {
    expect(initialFilter({ kind: "project" }, state.sources)).toEqual({
      services: ["backlog", "github", "gitlab"],
      sourceKey: null,
    });
    expect(
      applyFilter(state.tasks, initialFilter({ kind: "project" }, state.sources)),
    ).toHaveLength(4);
  });

  it("サービスの範囲は、そのサービスの課題だけを最初に見せる", () => {
    const filter = initialFilter({ kind: "service", service: "github" }, state.sources);
    expect(filter).toEqual({ services: ["github"], sourceKey: null });
    expect(applyFilter(state.tasks, filter).map((t) => t.id)).toEqual(["g1", "g2"]);
  });

  it("サービスの印を足すと、他のサービスの課題が足される", () => {
    const filter = { services: ["github", "gitlab"] as Service[], sourceKey: null };
    expect(applyFilter(state.tasks, filter).map((t) => t.id)).toEqual(["g1", "l1", "g2"]);
  });

  it("取得元の範囲は、その取得元の課題だけを見せる", () => {
    const filter = initialFilter(
      { kind: "source", sourceKey: "github:github.com/org/front" },
      state.sources,
    );
    expect(filter).toEqual({ services: ["github"], sourceKey: "github:github.com/org/front" });
    expect(applyFilter(state.tasks, filter).map((t) => t.id)).toEqual(["g1", "g2"]);
  });

  it("知らない取得元の範囲は、何も見せない", () => {
    const filter = initialFilter({ kind: "source", sourceKey: "nothing" }, state.sources);
    expect(filter.services).toEqual([]);
    expect(applyFilter(state.tasks, filter)).toEqual([]);
  });

  it("見せている範囲の取得元だけを選ぶ", () => {
    const filter = { services: ["github"] as Service[], sourceKey: "github:github.com/org/api" };
    expect(visibleSources(state.sources, filter).map((s) => s.sourceKey)).toEqual([
      "github:github.com/org/api",
    ]);
    expect(
      visibleSources(state.sources, { services: ["gitlab"], sourceKey: null }).map(
        (s) => s.sourceKey,
      ),
    ).toEqual(["gitlab:gitlab.com/g/p"]);
  });
});

describe("lastRefreshed", () => {
  const status = (fetchedAt: string | null) => ({
    sourceKey: "k",
    sourceLabel: "l",
    service: "github" as const,
    fetchedAt,
    error: null,
  });

  it("見せている範囲の fetchedAt の一番古いものを返す", () => {
    expect(
      lastRefreshed([
        status("2026-12-03T00:00:00Z"),
        status("2026-12-01T00:00:00Z"),
        status("2026-12-02T00:00:00Z"),
      ]),
    ).toBe("2026-12-01T00:00:00Z");
  });

  it("一度も取っていない取得元が1つでもあれば null", () => {
    expect(lastRefreshed([status("2026-12-03T00:00:00Z"), status(null)])).toBeNull();
  });

  it("取得元がなければ null", () => {
    expect(lastRefreshed([])).toBeNull();
  });
});

describe("更新の範囲と失敗の表示(FR-004、FR-005、FR-016)", () => {
  it("範囲から取得元を選ぶ", () => {
    expect(sourcesInScope(sources, { kind: "project" })).toHaveLength(4);
    expect(
      sourcesInScope(sources, { kind: "service", service: "github" }).map((s) => s.label),
    ).toEqual(["org/front", "org/api"]);
    expect(
      sourcesInScope(sources, { kind: "source", sourceKey: "gitlab:gitlab.com/g/p" }).map(
        (s) => s.label,
      ),
    ).toEqual(["g/p"]);
  });

  it("失敗と、取りきれていない印と、一度も取っていない時刻を状態に入れる", () => {
    const partial: CacheFile = {
      version: 5,
      sources: {
        "github:github.com/org/front": {
          fetchedAt: "",
          complete: false,
          tasks: [task("g1", "github")],
          commentsSince: null,
          refetch: null,
        },
      },
    };
    const errors = new Map([["gitlab:gitlab.com/g/p", { kind: "auth" as const, status: 401 }]]);
    const state = buildState("案件", { kind: "project" }, sources, partial, false, errors);
    const front = state.sources.find((s) => s.sourceKey === "github:github.com/org/front");
    expect(front).toMatchObject({ fetchedAt: null, incomplete: true });
    expect(state.sources.find((s) => s.sourceKey === "gitlab:gitlab.com/g/p")?.error).toEqual({
      kind: "auth",
      status: 401,
    });
    expect(
      state.sources.find((s) => s.sourceKey === "backlog:b.example/PROJ_A"),
    ).not.toHaveProperty("incomplete");
    expect(lastRefreshed(state.sources)).toBeNull();
  });
});

describe("buildState: PR/MR の状態(FR-012)", () => {
  it("TaskView に review を含め、状態の取得の失敗は取得元ごとの reviewFailed に入れる", () => {
    const review = { approval: "approved", ci: "success", conflict: false } as const;
    const cache: CacheFile = {
      version: 5,
      sources: {
        "github:github.com/org/front": {
          fetchedAt: "2026-12-01T00:00:00Z",
          complete: true,
          tasks: [
            task("github:github.com/org/front#9", "github", { kind: "pull_request", review }),
          ],
          commentsSince: null,
          refetch: null,
        },
      },
    };
    const state = buildState(
      "案件",
      { kind: "project" },
      sources,
      cache,
      false,
      new Map(),
      [],
      new Map(),
      new Set(["github:github.com/org/front"]),
    );
    expect(state.tasks[0]?.review).toEqual(review);
    const flags = state.sources.map((s) => [s.sourceLabel, s.reviewFailed ?? false]);
    expect(flags).toEqual(
      expect.arrayContaining([
        ["org/front", true],
        ["g/p", false],
      ]),
    );
    expect(state.sources.find((s) => s.sourceLabel === "g/p")).not.toHaveProperty("reviewFailed");
  });
});

describe("buildState: 同じ PR が2つの取得元から来たとき(FR-004、FR-013)", () => {
  it("1つにまとめ、取得元は updatedAt が新しい方になる", () => {
    const pull = (over: Partial<Task>) =>
      task("github:github.com/org/front#9", "github", { kind: "pull_request", ...over });
    const both: CacheFile = {
      version: 5,
      sources: {
        "github:github.com/org/front": {
          fetchedAt: "2026-12-01T00:00:00Z",
          complete: true,
          tasks: [pull({ updatedAt: "2026-12-01T00:00:00Z" })],
          commentsSince: null,
          refetch: null,
        },
        "github:github.com/org/api": {
          fetchedAt: "2026-12-01T00:00:00Z",
          complete: true,
          tasks: [pull({ updatedAt: "2026-12-02T00:00:00Z" })],
          commentsSince: null,
          refetch: null,
        },
      },
    };
    const state = buildState("案件A", { kind: "project" }, sources, both, false);
    expect(state.tasks).toHaveLength(1);
    expect(state.tasks[0]).toMatchObject({
      kind: "pull_request",
      sourceKey: "github:github.com/org/api",
    });
  });
});

describe("buildState の担当者の名寄せ", () => {
  const named: CacheFile = {
    version: 5,
    sources: {
      "backlog:b.example/PROJ_A": {
        fetchedAt: "2026-12-03T00:00:00Z",
        complete: true,
        tasks: [task("b1", "backlog", { assignee: "Taro Yamada" }), task("b2", "backlog")],
        commentsSince: null,
        refetch: null,
      },
      "gitlab:gitlab.com/g/p": {
        fetchedAt: "2026-12-02T00:00:00Z",
        complete: true,
        tasks: [task("l1", "gitlab", { assignee: "tyamada01" })],
        commentsSince: null,
        refetch: null,
      },
    },
  };
  const members = [{ name: "山田 太郎", accounts: ["taroyamada", "tyamada01"] }];

  it("対応表の名前が assigneeName に入り、元の表記は Webview へ渡さない", () => {
    const state = buildState(
      "案件",
      { kind: "project" },
      sources,
      named,
      false,
      new Map(),
      members,
    );
    const names = state.tasks.map((t) => t.assigneeName ?? "");
    expect(names.sort()).toEqual(["", "山田 太郎", "山田 太郎"]);
    expect(state.tasks.every((t) => !("assignee" in t))).toBe(true);
  });

  it("対応表がなければ元の表記のまま", () => {
    const state = buildState("案件", { kind: "project" }, sources, named, false);
    expect(state.tasks.map((t) => t.assigneeName ?? "").sort()).toEqual([
      "",
      "Taro Yamada",
      "tyamada01",
    ]);
  });

  it("表記だけ違う担当者は1人にまとまり、assigneeTip に元の表記とサービスが入る", () => {
    const state = buildState("案件", { kind: "project" }, sources, named, false, new Map(), [
      { name: "別人", accounts: ["x"] },
    ]);
    expect(state.tasks.map((t) => t.assigneeTip)).toEqual([null, null, null]);
    const similar: CacheFile = {
      ...named,
      sources: {
        ...named.sources,
        "gitlab:gitlab.com/g/p": {
          fetchedAt: "2026-12-02T00:00:00Z",
          complete: true,
          tasks: [task("l1", "gitlab", { assignee: "taro_yamada" })],
          commentsSince: null,
          refetch: null,
        },
      },
    };
    const merged = buildState("案件", { kind: "project" }, sources, similar, false);
    const tips = merged.tasks.map((t) => t.assigneeTip).filter((t) => t !== null);
    expect(tips).toEqual([
      "Taro Yamada(Backlog)、taro_yamada(GitLab)",
      "Taro Yamada(Backlog)、taro_yamada(GitLab)",
    ]);
    expect(merged.tasks.map((t) => t.assigneeName).filter((n) => n !== null)).toEqual([
      "Taro Yamada",
      "Taro Yamada",
    ]);
  });
});

describe("buildState の待つ分(FR-006)", () => {
  const entry = (complete: boolean) => ({
    fetchedAt: "2026-12-01T00:00:00Z",
    complete,
    tasks: [],
    commentsSince: null,
    refetch: null,
  });
  const source = { key: "github:github.com/org/a", label: "org/a", service: "github" as const };

  it("取りきれていない取得元にだけ、待つ分を入れる", () => {
    const waits = new Map([[source.key, 7]]);
    const make = (complete: boolean) =>
      buildState(
        "案件",
        { kind: "project" },
        [source],
        { version: 5, sources: { [source.key]: entry(complete) } },
        false,
        new Map(),
        [],
        new Map(),
        new Set(),
        waits,
      ).sources[0];
    expect(make(false)).toMatchObject({ incomplete: true, incompleteWaitMinutes: 7 });
    expect(make(true)).not.toHaveProperty("incompleteWaitMinutes");
  });
});
