import { describe, expect, it } from "vitest";
import {
  appendCommentRefs,
  applyReviews,
  mergeDiff,
  mergeAcrossSources,
} from "../../src/core/merge";
import type { PullRequestState, Task } from "../../src/core/types";

function pull(over: Partial<Task> = {}): Task {
  return {
    id: "github:github.com/org/repo#9",
    kind: "pull_request",
    service: "github",
    title: "PR",
    status: "open",
    closed: false,
    assignee: null,
    start: null,
    due: null,
    url: "https://github.com/org/repo/pull/9",
    closedAt: null,
    updatedAt: "2026-12-01T00:00:00Z",
    refs: [],
    commentRefs: [],
    review: null,
    ...over,
  };
}

describe("同じ PR が2つの取得元から来たとき(FR-004、FR-013)", () => {
  it("1つにまとめ、updatedAt が新しい方を残す", () => {
    const fromRepo = pull({ updatedAt: "2026-12-01T00:00:00Z", status: "open" });
    const fromProjects = pull({
      updatedAt: "2026-12-02T00:00:00Z",
      status: "merged",
      closed: true,
      url: "https://github.com/org/repo/pull/9?from=projects",
    });
    const merged = mergeDiff([], [fromProjects, fromRepo]);
    expect(merged).toEqual([fromProjects]);
    expect(mergeDiff([], [fromRepo, fromProjects])).toEqual([fromProjects]);
  });

  it("種類は残った方のものを持ち、課題と PR の id は重ならない", () => {
    const issue = pull({ id: "github:github.com/org/repo#1", kind: "issue" });
    const merged = mergeDiff([issue], [pull()]);
    expect(merged.map((t) => t.kind).sort()).toEqual(["issue", "pull_request"]);
  });

  it("GitLab は課題(#)とマージリクエスト(!)で別の id になる", () => {
    const issue = pull({ id: "gitlab:gitlab.com/g/p#3", kind: "issue", service: "gitlab" });
    const mr = pull({ id: "gitlab:gitlab.com/g/p!3", kind: "merge_request", service: "gitlab" });
    expect(mergeDiff([issue], [mr])).toHaveLength(2);
  });
});

describe("案件の中で取得元をまたいで重なったとき", () => {
  const view = (sourceKey: string, over: Partial<Task> = {}) => ({ ...pull(over), sourceKey });

  it("1つにまとめ、取得元は updatedAt が新しい方になる", () => {
    const repo = view("github:github.com/org/repo", { updatedAt: "2026-12-01T00:00:00Z" });
    const projects = view("github:github.com/orgs/org/projects/1", {
      updatedAt: "2026-12-03T00:00:00Z",
    });
    expect(mergeAcrossSources([repo, projects])).toEqual([projects]);
    expect(mergeAcrossSources([projects, repo])).toEqual([projects]);
  });

  it("同じ時刻なら、後に来た方", () => {
    const a = view("a");
    const b = view("b");
    expect(mergeAcrossSources([a, b])).toEqual([b]);
  });

  it("id が違うものは、すべて残して順番も変えない", () => {
    const a = view("a", { id: "x#1" });
    const b = view("a", { id: "x#2" });
    expect(mergeAcrossSources([a, b])).toEqual([a, b]);
  });
});

describe("取得で上書きするとき、取得では読まない項目は old の値を引き継ぐ(FR-009)", () => {
  const state = { approval: "approved", ci: null, conflict: false } as const;

  it("commentRefs は old の値を引き継ぎ、refs は fetched の値になる", () => {
    const old = pull({ refs: ["github:github.com/org/repo#1"], commentRefs: ["backlog-key:A-1"] });
    const fetched = pull({
      refs: ["github:github.com/org/repo#2"],
      updatedAt: "2026-12-02T00:00:00Z",
    });
    const [merged] = mergeDiff([old], [fetched]);
    expect(merged?.commentRefs).toEqual(["backlog-key:A-1"]);
    expect(merged?.refs).toEqual(["github:github.com/org/repo#2"]);
    expect(merged?.updatedAt).toBe("2026-12-02T00:00:00Z");
  });

  it("review は old の値を引き継ぐ", () => {
    const [merged] = mergeDiff(
      [pull({ review: state })],
      [pull({ updatedAt: "2026-12-02T00:00:00Z" })],
    );
    expect(merged?.review).toEqual(state);
  });

  it("old にないタスクは、fetched の値のまま", () => {
    expect(mergeDiff([], [pull()])).toEqual([pull()]);
  });
});

describe("コメントの参照を足す(FR-003)", () => {
  it("新しい参照を後ろに足し、重複は先に出た方に残す", () => {
    expect(appendCommentRefs(["a:1", "b:2"], ["b:2", "c:3", "a:1", "d:4"])).toEqual([
      "a:1",
      "b:2",
      "c:3",
      "d:4",
    ]);
  });

  it("先頭の50件で切る", () => {
    const first = Array.from({ length: 30 }, (_, i) => `x:${String(i)}`);
    const more = Array.from({ length: 40 }, (_, i) => `y:${String(i)}`);
    const result = appendCommentRefs(first, more);
    expect(result).toHaveLength(50);
    expect(result.slice(0, 30)).toEqual(first);
    expect(result[49]).toBe("y:19");
  });

  it("足す参照がなければ、そのまま", () => {
    expect(appendCommentRefs(["a:1"], [])).toEqual(["a:1"]);
  });
});

describe("applyReviews(FR-016)", () => {
  const ok: PullRequestState = { approval: "approved", ci: "success", conflict: false };
  const old: PullRequestState = { approval: "none", ci: null, conflict: null };

  it("読めたものだけ置き換える。読めなかった開いているものは null", () => {
    const a = pull({ id: "a", review: old });
    const b = pull({ id: "b", review: old });
    const result = applyReviews([a, b], new Map([["a", ok]]), false);
    expect(result.map((t) => t.review)).toEqual([ok, null]);
  });

  it("完了したものと課題は、いつも null", () => {
    const merged = pull({ id: "m", closed: true, status: "merged", review: old });
    const issue = pull({ id: "i", kind: "issue", review: old });
    const states = new Map([
      ["m", ok],
      ["i", ok],
    ]);
    expect(applyReviews([merged, issue], states, false).map((t) => t.review)).toEqual([null, null]);
  });

  it("取得に失敗したとき(states が null)は、開いているものを null にする", () => {
    const a = pull({ id: "a", review: ok });
    expect(applyReviews([a], null, false)[0]?.review).toBeNull();
  });

  it("keepMissing なら、今回読んでいない開いているものは前の値のまま", () => {
    const a = pull({ id: "a", review: old });
    expect(applyReviews([a], new Map(), true)[0]?.review).toEqual(old);
  });

  it("元のタスクは書き換えない", () => {
    const a = pull({ id: "a", review: old });
    applyReviews([a], new Map([["a", ok]]), false);
    expect(a.review).toEqual(old);
  });
});

describe("applyReviews の forget(FR-004)", () => {
  const open = { approval: "approved", ci: "success", conflict: false } as const;
  const pr = (id: string): Task => ({
    id,
    kind: "pull_request",
    service: "github",
    title: id,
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
    review: open,
  });

  it("forget の id は null、ほかは keepMissing で前のまま", () => {
    const result = applyReviews([pr("a"), pr("b")], new Map(), true, new Set(["a"]));
    expect(result.map((t) => t.review)).toEqual([null, open]);
  });
});
