import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { fetchGitlab } from "../../../src/adapters/gitlab";
import { failureOf, makeSource, useMsw } from "../../helpers/msw";

const server = useMsw();
const MR_URL = "https://gitlab.com/api/v4/projects/group%2Fsub%2Fproject/merge_requests";
beforeEach(() => {
  server.use(http.get(MR_URL, () => HttpResponse.json([])));
});
const source = makeSource("gitlab", "https://gitlab.com/group/sub/project");
const TOKEN = "gitlab-test-token";
const BASE = "https://gitlab.com/api/v4/projects/group%2Fsub%2Fproject/issues";

function issue(iid: number, over: Record<string, unknown> = {}) {
  return {
    iid,
    title: `課題 ${String(iid)}`,
    state: "opened",
    assignee: { username: "hanako" },
    due_date: "2026-12-20",
    web_url: `https://gitlab.com/group/sub/project/-/issues/${String(iid)}`,
    updated_at: "2026-12-10T05:00:00Z",
    ...over,
  };
}

describe("GitLab の呼び方(docs/外部API.md)", () => {
  it("パスをエンコードし、トークンのヘッダーをつけ、100件ずつ取る", async () => {
    const seen: Request[] = [];
    server.use(
      http.get(BASE, ({ request }) => {
        seen.push(request.clone());
        return HttpResponse.json([issue(1)]);
      }),
    );
    const result = await fetchGitlab(source, TOKEN, { since: null });
    const q = new URL(seen[0]?.url ?? "").searchParams;
    expect(q.get("scope")).toBe("all");
    expect(q.get("per_page")).toBe("100");
    expect(q.get("page")).toBe("1");
    expect(q.has("updated_after")).toBe(false);
    expect(seen[0]?.headers.get("private-token")).toBe(TOKEN);
    expect(result.complete).toBe(true);
  });

  it("課題を共通のタスクに変える", async () => {
    server.use(
      http.get(BASE, () =>
        HttpResponse.json([
          issue(1),
          issue(2, { state: "closed", assignee: null, due_date: null }),
        ]),
      ),
    );
    const { tasks } = await fetchGitlab(source, TOKEN, { since: null });
    expect(tasks[0]).toEqual({
      closedAt: null,
      id: "gitlab:gitlab.com/group/sub/project#1",
      kind: "issue",
      service: "gitlab",
      title: "課題 1",
      status: "opened",
      closed: false,
      assignee: "hanako",
      start: null,
      due: "2026-12-20",
      url: "https://gitlab.com/group/sub/project/-/issues/1",
      updatedAt: "2026-12-10T05:00:00Z",
      refs: [],
      commentRefs: [],
      review: null,
    });
    expect(tasks[1]).toMatchObject({ closed: true, assignee: null, due: null });
  });

  it("前回の時刻を updated_after に付ける", async () => {
    let seen: URL | undefined;
    server.use(
      http.get(BASE, ({ request }) => {
        seen = new URL(request.url);
        return HttpResponse.json([]);
      }),
    );
    await fetchGitlab(source, TOKEN, { since: "2026-12-05T01:02:03.000Z" });
    expect(seen?.searchParams.get("updated_after")).toBe("2026-12-05T01:02:03.000Z");
  });

  it("100件ちょうどなら次のページへ進み、100件より少なければ終わる", async () => {
    const pages: string[] = [];
    server.use(
      http.get(BASE, ({ request }) => {
        const page = new URL(request.url).searchParams.get("page") ?? "";
        pages.push(page);
        return HttpResponse.json(
          page === "1" ? Array.from({ length: 100 }, (_, i) => issue(i + 1)) : [issue(500)],
        );
      }),
    );
    const result = await fetchGitlab(source, TOKEN, { since: null });
    expect(pages).toEqual(["1", "2"]);
    expect(result.tasks).toHaveLength(101);
    expect(result.complete).toBe(true);
  });

  it("20ページで止め、取りきれていないと返す", async () => {
    let calls = 0;
    server.use(
      http.get(BASE, () => {
        calls += 1;
        return HttpResponse.json(Array.from({ length: 100 }, (_, i) => issue(calls * 1000 + i)));
      }),
    );
    const result = await fetchGitlab(source, TOKEN, { since: null });
    expect(calls).toBe(20);
    expect(result.complete).toBe(false);
    expect(result.next).toBe("21");
  });

  it.each([
    [401, "auth"],
    [403, "auth"],
    [404, "notFound"],
    [429, "rateLimit"],
    [500, "http"],
  ] as const)("%i は %s", async (status, kind) => {
    server.use(http.get(BASE, () => HttpResponse.json({}, { status })));
    const failure = await failureOf(fetchGitlab(source, TOKEN, { since: null }));
    expect(failure.error).toEqual({ kind, sourceLabel: "project", status });
  });

  it("返事が配列でなければ invalidResponse", async () => {
    server.use(http.get(BASE, () => HttpResponse.json({})));
    expect((await failureOf(fetchGitlab(source, TOKEN, { since: null }))).error.kind).toBe(
      "invalidResponse",
    );
  });
});

describe("GitLab の全部取り直し(docs/外部API.md「全部取り直すときの並び」)", () => {
  it("作った順の古い順で、updated_after は付けない", async () => {
    let seen: URL | undefined;
    server.use(
      http.get(BASE, ({ request }) => {
        seen = new URL(request.url);
        return HttpResponse.json([issue(1)]);
      }),
    );
    await fetchGitlab(source, TOKEN, { since: "2026-12-05T00:00:00Z", refetch: { resume: null } });
    expect(seen?.searchParams.get("order_by")).toBe("created_at");
    expect(seen?.searchParams.get("sort")).toBe("asc");
    expect(seen?.searchParams.has("updated_after")).toBe(false);
    expect(seen?.searchParams.get("page")).toBe("1");
  });

  it("20ページで止まったら、最後に取ったページを続きの位置にし、そこから続けられる", async () => {
    server.use(
      http.get(BASE, ({ request }) => {
        const page = Number(new URL(request.url).searchParams.get("page") ?? "1");
        return HttpResponse.json(Array.from({ length: 100 }, (_, i) => issue(page * 1000 + i)));
      }),
    );
    const result = await fetchGitlab(source, TOKEN, { since: null, refetch: { resume: null } });
    expect(result.complete).toBe(false);
    expect(result.next).toBe("20");

    const pages: string[] = [];
    server.use(
      http.get(BASE, ({ request }) => {
        pages.push(new URL(request.url).searchParams.get("page") ?? "");
        return HttpResponse.json([issue(1)]);
      }),
    );
    const rest = await fetchGitlab(source, TOKEN, { since: null, refetch: { resume: "20" } });
    expect(pages).toEqual(["20"]);
    expect(rest.complete).toBe(true);
  });
});

const MRS = "https://gitlab.com/api/v4/projects/group%2Fsub%2Fproject/merge_requests";

function mr(iid: number, over: Record<string, unknown> = {}) {
  return {
    iid,
    title: `MR ${String(iid)}`,
    state: "opened",
    draft: false,
    assignee: { username: "hanako" },
    due_date: "2026-12-20",
    web_url: `https://gitlab.com/group/sub/project/-/merge_requests/${String(iid)}`,
    updated_at: "2026-12-10T05:00:00Z",
    ...over,
  };
}

describe("GitLab のマージリクエスト(FR-002、FR-003、FR-005、FR-006、FR-014)", () => {
  it("課題を取り終えてから、state=all でマージリクエストを取る", async () => {
    const order: string[] = [];
    let mrQuery: URL | undefined;
    server.use(
      http.get(BASE, () => {
        order.push("issues");
        return HttpResponse.json([issue(1)]);
      }),
      http.get(MRS, ({ request }) => {
        order.push("mrs");
        mrQuery = new URL(request.url);
        return HttpResponse.json([mr(2)]);
      }),
    );
    const result = await fetchGitlab(source, TOKEN, { since: "2026-12-05T00:00:00Z" });
    expect(order).toEqual(["issues", "mrs"]);
    expect(mrQuery?.searchParams.get("state")).toBe("all");
    expect(mrQuery?.searchParams.get("per_page")).toBe("100");
    expect(mrQuery?.searchParams.get("updated_after")).toBe("2026-12-05T00:00:00Z");
    expect(result.tasks.map((t) => t.kind)).toEqual(["issue", "merge_request"]);
    expect(result.complete).toBe(true);
  });

  it("マージリクエストの id は ! で見分け、start と due は null", async () => {
    server.use(
      http.get(BASE, () => HttpResponse.json([])),
      http.get(MRS, () => HttpResponse.json([mr(2)])),
    );
    const { tasks } = await fetchGitlab(source, TOKEN, { since: null });
    expect(tasks[0]).toEqual({
      closedAt: null,
      id: "gitlab:gitlab.com/group/sub/project!2",
      kind: "merge_request",
      service: "gitlab",
      title: "MR 2",
      status: "opened",
      closed: false,
      assignee: "hanako",
      start: null,
      due: null,
      url: "https://gitlab.com/group/sub/project/-/merge_requests/2",
      updatedAt: "2026-12-10T05:00:00Z",
      refs: [],
      commentRefs: [],
      review: null,
    });
  });

  it.each([
    ["opened", false, "opened", false],
    ["opened", true, "draft", false],
    ["closed", true, "closed", true],
    ["merged", false, "merged", true],
    ["locked", false, "locked", false],
    ["weird", false, "不明", false],
  ] as const)("state=%s draft=%s は %s、closed=%s", async (state, draft, status, closed) => {
    server.use(
      http.get(BASE, () => HttpResponse.json([])),
      http.get(MRS, () => HttpResponse.json([mr(3, { state, draft })])),
    );
    const { tasks } = await fetchGitlab(source, TOKEN, { since: null });
    expect(tasks[0]).toMatchObject({ status, closed });
  });

  it("下書きは API の項目だけで判定し、題名の Draft: は見ない", async () => {
    server.use(
      http.get(BASE, () => HttpResponse.json([])),
      http.get(MRS, () =>
        HttpResponse.json([
          mr(4, { title: "Draft: 題名だけ", draft: false }),
          mr(5, { title: "普通の題名", draft: true }),
        ]),
      ),
    );
    const { tasks } = await fetchGitlab(source, TOKEN, { since: null });
    expect(tasks.map((t) => t.status)).toEqual(["opened", "draft"]);
  });

  it("ページの上限は課題とマージリクエストを合わせて20ページ", async () => {
    let issueCalls = 0;
    let mrCalls = 0;
    server.use(
      http.get(BASE, ({ request }) => {
        issueCalls += 1;
        const page = Number(new URL(request.url).searchParams.get("page"));
        return HttpResponse.json(
          page < 3 ? Array.from({ length: 100 }, (_, i) => issue(page * 1000 + i)) : [issue(1)],
        );
      }),
      http.get(MRS, ({ request }) => {
        mrCalls += 1;
        const page = Number(new URL(request.url).searchParams.get("page"));
        return HttpResponse.json(Array.from({ length: 100 }, (_, i) => mr(page * 1000 + i)));
      }),
    );
    const result = await fetchGitlab(source, TOKEN, { since: null });
    expect(issueCalls).toBe(3);
    expect(mrCalls).toBe(17);
    expect(result.complete).toBe(false);
  });

  it("マージリクエストの取得が失敗したら、取得元の失敗にする", async () => {
    server.use(
      http.get(BASE, () => HttpResponse.json([issue(1)])),
      http.get(MRS, () => HttpResponse.json({}, { status: 500 })),
    );
    const failure = await failureOf(fetchGitlab(source, TOKEN, { since: null }));
    expect(failure.error).toEqual({ kind: "http", sourceLabel: "project", status: 500 });
  });

  it("マージリクエストの返事が配列でなければ invalidResponse", async () => {
    server.use(
      http.get(BASE, () => HttpResponse.json([])),
      http.get(MRS, () => HttpResponse.json({})),
    );
    expect((await failureOf(fetchGitlab(source, TOKEN, { since: null }))).error.kind).toBe(
      "invalidResponse",
    );
  });
});

describe("GitLab の全部取り直しの続き(stream、FR-006)", () => {
  it("課題をちょうど20ページで取り終えたら、続きはマージリクエストのページ1になる", async () => {
    let mrCalls = 0;
    server.use(
      http.get(BASE, ({ request }) => {
        const page = Number(new URL(request.url).searchParams.get("page"));
        const length = page < 20 ? 100 : 5;
        return HttpResponse.json(Array.from({ length }, (_, i) => issue(page * 1000 + i)));
      }),
      http.get(MRS, () => {
        mrCalls += 1;
        return HttpResponse.json([]);
      }),
    );
    const result = await fetchGitlab(source, TOKEN, { since: null, refetch: { resume: null } });
    expect(mrCalls).toBe(0);
    expect(result.complete).toBe(false);
    expect(result.stream).toBe("merge_requests");
    expect(result.next).toBe("1");
  });

  it("stream が merge_requests なら、課題を取らず、その位置からマージリクエストを取る", async () => {
    let issueCalls = 0;
    const pages: string[] = [];
    server.use(
      http.get(BASE, () => {
        issueCalls += 1;
        return HttpResponse.json([]);
      }),
      http.get(MRS, ({ request }) => {
        pages.push(new URL(request.url).searchParams.get("page") ?? "");
        return HttpResponse.json([mr(9)]);
      }),
    );
    const result = await fetchGitlab(source, TOKEN, {
      since: null,
      refetch: { resume: "1", stream: "merge_requests" },
    });
    expect(issueCalls).toBe(0);
    expect(pages).toEqual(["1"]);
    expect(result.complete).toBe(true);
    expect(result.tasks.map((t) => t.id)).toEqual(["gitlab:gitlab.com/group/sub/project!9"]);
  });

  it("マージリクエストの途中で20ページに届いたら、stream を merge_requests にして最後のページから続ける", async () => {
    server.use(
      http.get(MRS, ({ request }) => {
        const page = Number(new URL(request.url).searchParams.get("page"));
        return HttpResponse.json(Array.from({ length: 100 }, (_, i) => mr(page * 1000 + i)));
      }),
    );
    const result = await fetchGitlab(source, TOKEN, {
      since: null,
      refetch: { resume: "1", stream: "merge_requests" },
    });
    expect(result.complete).toBe(false);
    expect(result.stream).toBe("merge_requests");
    expect(result.next).toBe("20");
  });
});

describe("GitLab の参照(FR-001)", () => {
  it("課題は題名と説明から、マージリクエストはブランチ名からも refs を作る", async () => {
    server.use(
      http.get(BASE, () => HttpResponse.json([issue(1, { description: "see !4 and #2" })])),
      http.get(MRS, () =>
        HttpResponse.json([
          mr(4, { description: "relates #1", source_branch: "feature/PROJ-123-login" }),
        ]),
      ),
    );
    const { tasks } = await fetchGitlab(source, TOKEN, { since: null });
    expect(tasks[0]?.refs).toEqual([
      "gitlab:gitlab.com/group/sub/project!4",
      "gitlab:gitlab.com/group/sub/project#2",
    ]);
    expect(tasks[1]?.refs).toEqual([
      "gitlab:gitlab.com/group/sub/project#1",
      "backlog-key:PROJ-123",
    ]);
    expect(tasks[1]?.commentRefs).toEqual([]);
  });

  it("課題のブランチ名は読まない(課題にブランチはない)", async () => {
    server.use(http.get(BASE, () => HttpResponse.json([issue(1, { source_branch: "PROJ-9-x" })])));
    const { tasks } = await fetchGitlab(source, TOKEN, { since: null });
    expect(tasks[0]?.refs).toEqual([]);
  });
});

describe("GitLab の呼び出しの上限(FR-002、FR-005、FR-010)", () => {
  it("429 は rateLimit で、retry-after の秒数から待つ分を付ける", async () => {
    server.use(
      http.get(BASE, () =>
        HttpResponse.json({}, { status: 429, headers: { "retry-after": "61" } }),
      ),
    );
    const failure = await failureOf(fetchGitlab(source, TOKEN, { since: null }));
    expect(failure.error).toMatchObject({ kind: "rateLimit", status: 429, waitMinutes: 2 });
  });

  it("403 で ratelimit-remaining が 0 なら rateLimit。retry-after は上限にしない", async () => {
    server.use(
      http.get(BASE, () =>
        HttpResponse.json(
          {},
          { status: 403, headers: { "ratelimit-remaining": "0", "retry-after": "600" } },
        ),
      ),
    );
    const failure = await failureOf(fetchGitlab(source, TOKEN, { since: null }));
    expect(failure.error.kind).toBe("rateLimit");
    expect(failure.error.waitMinutes).toBeUndefined();
  });

  it("retry-after だけの 403 は auth のまま", async () => {
    server.use(
      http.get(BASE, () =>
        HttpResponse.json({}, { status: 403, headers: { "retry-after": "60" } }),
      ),
    );
    const failure = await failureOf(fetchGitlab(source, TOKEN, { since: null }));
    expect(failure.error.kind).toBe("auth");
  });
});

describe("GitLab の完了日(FR-006)", () => {
  it("closed の課題は closed_at の日付の部分を closedAt にし、追加の呼び出しはしない", async () => {
    let calls = 0;
    server.use(
      http.get(BASE, () => {
        calls += 1;
        return HttpResponse.json([
          issue(1, { state: "closed", closed_at: "2026-12-10T23:30:00Z" }),
          issue(2),
          issue(3, { state: "closed" }),
          issue(4, { state: "closed", closed_at: "2026-02-30T00:00:00Z" }),
          issue(5, { state: "closed", closed_at: null }),
          issue(6, { state: "opened", closed_at: "2026-12-10T00:00:00Z" }),
        ]);
      }),
    );
    const { tasks } = await fetchGitlab(source, TOKEN, { since: null });
    expect(tasks.map((t) => t.closedAt)).toEqual(["2026-12-10", null, null, null, null, null]);
    expect(calls).toBe(1);
  });

  it("マージリクエストの closedAt はいつも null", async () => {
    server.use(
      http.get(BASE, () => HttpResponse.json([])),
      http.get(MRS, () =>
        HttpResponse.json([mr(2, { state: "merged", closed_at: "2026-12-10T00:00:00Z" })]),
      ),
    );
    const { tasks } = await fetchGitlab(source, TOKEN, { since: null });
    expect(tasks.map((t) => t.closedAt)).toEqual([null]);
  });
});
