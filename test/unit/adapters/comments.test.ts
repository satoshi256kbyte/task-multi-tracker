// コメントの取得(docs/外部API.md「本文とコメント」、contracts/comment-fetch.md)。
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { fetchComments } from "../../../src/adapters/comments";
import { failureOf, makeSource, useMsw } from "../../helpers/msw";

const server = useMsw();
const TOKEN = "comment-test-token";
const SECRET_TEXT = "ひみつのコメント本文";

const backlog = makeSource("backlog", "https://example.backlog.com/projects/PROJ");
const BACKLOG_ACTIVITIES = "https://example.backlog.com/api/v2/projects/PROJ/activities";
const github = makeSource("github", "https://github.com/org/repo");
const GITHUB_COMMENTS = "https://api.github.com/repos/org/repo/issues/comments";
const gitlab = makeSource("gitlab", "https://gitlab.com/group/project");
const GITLAB_GRAPHQL = "https://gitlab.com/api/graphql";

function activity(id: number, keyId: number, content: string) {
  return {
    id,
    project: { projectKey: "PROJ" },
    content: { key_id: keyId, comment: { content } },
  };
}

function ghComment(n: number, updatedAt: string, body: string) {
  return {
    issue_url: `https://api.github.com/repos/org/repo/issues/${String(n)}`,
    updated_at: updatedAt,
    body,
  };
}

function note(body: string, system = false) {
  return { body, system };
}

interface GraphqlBody {
  query: string;
  variables: Record<string, unknown>;
}

/** GitLab の問い合わせへ、課題とマージリクエストを別々に返す偽の返事 */
function gitlabReply(
  issues: { iid: number; updatedAt: string; notes: ReturnType<typeof note>[] }[],
  merges: { iid: number; updatedAt: string; notes: ReturnType<typeof note>[] }[],
  more: { issues?: boolean; merges?: boolean } = {},
) {
  const connection = (
    nodes: { iid: number; updatedAt: string; notes: ReturnType<typeof note>[] }[],
    hasNextPage: boolean,
  ) => ({
    pageInfo: { hasNextPage, endCursor: hasNextPage ? "cursor-next" : null },
    nodes: nodes.map((n) => ({
      iid: String(n.iid),
      updatedAt: n.updatedAt,
      notes: { nodes: n.notes },
    })),
  });
  return async ({ request }: { request: Request }) => {
    const body = (await request.json()) as GraphqlBody;
    const isMerge = body.query.includes("mergeRequests");
    return HttpResponse.json({
      data: {
        project: isMerge
          ? { mergeRequests: connection(merges, more.merges === true) }
          : { issues: connection(issues, more.issues === true) },
      },
    });
  };
}

describe("Backlog のコメント(課題へのコメントの活動)", () => {
  it("活動をまとめて読み、課題キーごとに参照だけを返す", async () => {
    const seen: URL[] = [];
    server.use(
      http.get(BACKLOG_ACTIVITIES, ({ request }) => {
        seen.push(new URL(request.url));
        return HttpResponse.json([
          activity(11, 1, `PROJ-2 を見てください ${SECRET_TEXT}`),
          activity(12, 2, "https://example.backlog.com/view/PROJ-3"),
        ]);
      }),
    );
    const result = await fetchComments(backlog, TOKEN, null);
    const q = seen[0]?.searchParams;
    expect(q?.getAll("activityTypeId[]")).toEqual(["3"]);
    expect(q?.get("count")).toBe("100");
    expect(q?.get("order")).toBe("asc");
    expect(q?.has("minId")).toBe(false);
    expect(q?.get("apiKey")).toBe(TOKEN);
    expect(result.status).toBe("done");
    expect(result.next).toBe("12");
    expect(Object.fromEntries(result.refs)).toEqual({
      "backlog:example.backlog.com/PROJ-1": ["backlog-key:PROJ-2"],
      "backlog:example.backlog.com/PROJ-2": ["backlog:example.backlog.com/PROJ-3"],
    });
  });

  it("続きの位置を minId に渡す。何も読めなければ位置は入力のまま", async () => {
    let seen: URL | undefined;
    server.use(
      http.get(BACKLOG_ACTIVITIES, ({ request }) => {
        seen = new URL(request.url);
        return HttpResponse.json([]);
      }),
    );
    const result = await fetchComments(backlog, TOKEN, "40");
    expect(seen?.searchParams.get("minId")).toBe("40");
    expect(result).toEqual({ refs: new Map(), next: "40", status: "done" });
  });

  it("100件ずつ続けて読み、20ページで partial と読んだところまでの next を返す", async () => {
    let calls = 0;
    server.use(
      http.get(BACKLOG_ACTIVITIES, () => {
        calls += 1;
        const start = calls * 1000;
        return HttpResponse.json(
          Array.from({ length: 100 }, (_, i) => activity(start + i, 1, "PROJ-9")),
        );
      }),
    );
    const result = await fetchComments(backlog, TOKEN, null);
    expect(calls).toBe(20);
    expect(result.status).toBe("partial");
    expect(result.next).toBe("20099");
  });
});

describe("GitHub のコメント(リポジトリの課題と PR)", () => {
  it("リポジトリ全体のコメントをまとめて読み、番号ごとに参照だけを返す", async () => {
    const seen: Request[] = [];
    server.use(
      http.get(GITHUB_COMMENTS, ({ request }) => {
        seen.push(request.clone());
        return HttpResponse.json([
          ghComment(5, "2026-12-10T00:00:00Z", `#7 と同じ ${SECRET_TEXT}`),
          ghComment(6, "2026-12-11T00:00:00Z", "https://github.com/org/repo/pull/8"),
        ]);
      }),
    );
    const result = await fetchComments(github, TOKEN, "2026-12-01T00:00:00Z");
    const q = new URL(seen[0]?.url ?? "").searchParams;
    expect(q.get("sort")).toBe("updated");
    expect(q.get("direction")).toBe("asc");
    expect(q.get("per_page")).toBe("100");
    expect(q.get("since")).toBe("2026-12-01T00:00:00Z");
    expect(seen[0]?.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
    expect(result.status).toBe("done");
    expect(result.next).toBe("2026-12-11T00:00:00Z");
    expect(Object.fromEntries(result.refs)).toEqual({
      "github:github.com/org/repo#5": ["github:github.com/org/repo#7"],
      "github:github.com/org/repo#6": ["github:github.com/org/repo#8"],
    });
  });

  it("最初は since を付けない。何も読めなければ位置は入力のまま", async () => {
    let seen: URL | undefined;
    server.use(
      http.get(GITHUB_COMMENTS, ({ request }) => {
        seen = new URL(request.url);
        return HttpResponse.json([]);
      }),
    );
    const result = await fetchComments(github, TOKEN, null);
    expect(seen?.searchParams.has("since")).toBe(false);
    expect(result).toEqual({ refs: new Map(), next: null, status: "done" });
  });

  it("20ページで partial と、読んだところまでの next を返す", async () => {
    let calls = 0;
    server.use(
      http.get(GITHUB_COMMENTS, () => {
        calls += 1;
        return HttpResponse.json([ghComment(1, `2026-12-${String(10 + calls)}T00:00:00Z`, "#2")], {
          headers: { Link: `<${GITHUB_COMMENTS}?page=${String(calls + 1)}>; rel="next"` },
        });
      }),
    );
    const result = await fetchComments(github, TOKEN, null);
    expect(calls).toBe(20);
    expect(result.status).toBe("partial");
    expect(result.next).toBe("2026-12-30T00:00:00Z");
  });

  it("課題の取得とは別に、20ページまで数える", async () => {
    // コメントだけで20ページ読める。課題のページを数えた残りではない
    let calls = 0;
    server.use(
      http.get(GITHUB_COMMENTS, () => {
        calls += 1;
        return HttpResponse.json([ghComment(1, "2026-12-11T00:00:00Z", "#2")], {
          headers: { Link: `<${GITHUB_COMMENTS}?page=${String(calls + 1)}>; rel="next"` },
        });
      }),
    );
    await fetchComments(github, TOKEN, null);
    expect(calls).toBe(20);
  });

  it("別のホストの次ページは、通信0回で forbiddenUrl になる", async () => {
    const evil: Request[] = [];
    server.use(
      http.get(GITHUB_COMMENTS, () =>
        HttpResponse.json([ghComment(1, "2026-12-11T00:00:00Z", "#2")], {
          headers: { Link: '<https://evil.test/page2>; rel="next"' },
        }),
      ),
      http.get("https://evil.test/page2", ({ request }) => {
        evil.push(request.clone());
        return HttpResponse.json([]);
      }),
    );
    const failure = await failureOf(fetchComments(github, TOKEN, null));
    expect(failure.error.kind).toBe("forbiddenUrl");
    expect(evil).toHaveLength(0);
  });

  it("https:// でない次ページは、通信0回で forbiddenUrl になる", async () => {
    const plain: Request[] = [];
    server.use(
      http.get(GITHUB_COMMENTS, () =>
        HttpResponse.json([ghComment(1, "2026-12-11T00:00:00Z", "#2")], {
          headers: {
            Link: '<http://api.github.com/repos/org/repo/issues/comments?page=2>; rel="next"',
          },
        }),
      ),
      http.get("http://api.github.com/repos/org/repo/issues/comments", ({ request }) => {
        plain.push(request.clone());
        return HttpResponse.json([]);
      }),
    );
    const failure = await failureOf(fetchComments(github, TOKEN, null));
    expect(failure.error.kind).toBe("forbiddenUrl");
    expect(plain).toHaveLength(0);
  });

  it("別のホストへのリダイレクトはたどらず、トークンも送らない", async () => {
    const evil: Request[] = [];
    server.use(
      http.get(
        GITHUB_COMMENTS,
        () => new HttpResponse(null, { status: 302, headers: { Location: "https://evil.test/x" } }),
      ),
      http.get("https://evil.test/x", ({ request }) => {
        evil.push(request.clone());
        return HttpResponse.json([]);
      }),
    );
    const failure = await failureOf(fetchComments(github, TOKEN, null));
    expect(failure.error.kind).toBe("redirect");
    expect(evil).toHaveLength(0);
  });

  it.each([
    [429, "rateLimit"],
    [500, "http"],
  ])("HTTP %i は SourceFailure(%s)で、文は入らない", async (status, kind) => {
    server.use(
      http.get(GITHUB_COMMENTS, () => HttpResponse.json({ message: SECRET_TEXT }, { status })),
    );
    const failure = await failureOf(fetchComments(github, TOKEN, null));
    expect(failure.error.kind).toBe(kind);
    expect(JSON.stringify(failure.error)).not.toContain(SECRET_TEXT);
    expect(failure.error.sourceLabel).toBe("repo");
  });

  it("通信の失敗は SourceFailure(network)で、URL もトークンも入らない", async () => {
    server.use(http.get(GITHUB_COMMENTS, () => HttpResponse.error()));
    const failure = await failureOf(fetchComments(github, TOKEN, null));
    expect(failure.error.kind).toBe("network");
    expect(JSON.stringify(failure.error)).not.toContain(TOKEN);
    expect(JSON.stringify(failure.error)).not.toContain("api.github.com");
  });

  it("トークンは取得元の urlPrefix のホストにだけ送る", async () => {
    const hosts: string[] = [];
    server.use(
      http.get(/.*/, ({ request }) => {
        if (request.headers.get("authorization") !== null) hosts.push(new URL(request.url).host);
        return HttpResponse.json([]);
      }),
    );
    await fetchComments(github, TOKEN, null);
    expect(hosts).toEqual(["api.github.com"]);
  });
});

describe("GitHub の Projects", () => {
  it("呼ばずに、空の結果と入力の位置を返す", async () => {
    const calls: string[] = [];
    server.use(
      http.all(/.*/, ({ request }) => {
        calls.push(request.url);
        return HttpResponse.json([]);
      }),
    );
    const projects = makeSource("github", "https://github.com/orgs/acme/projects/3");
    const result = await fetchComments(projects, TOKEN, "2026-12-01T00:00:00Z");
    expect(result).toEqual({ refs: new Map(), next: "2026-12-01T00:00:00Z", status: "done" });
    expect(calls).toHaveLength(0);
  });
});

describe("GitLab のコメント(GraphQL)", () => {
  it("課題とマージリクエストを別々に問い合わせ、system のメモは読まない", async () => {
    const bodies: GraphqlBody[] = [];
    const reply = gitlabReply(
      [
        {
          iid: 1,
          updatedAt: "2026-12-10T00:00:00Z",
          notes: [note(`!4 を参照 ${SECRET_TEXT}`), note("#9", true)],
        },
      ],
      [{ iid: 4, updatedAt: "2026-12-12T00:00:00Z", notes: [note("#1 の対応")] }],
    );
    server.use(
      http.post(GITLAB_GRAPHQL, async (info) => {
        bodies.push((await info.request.clone().json()) as GraphqlBody);
        expect(info.request.headers.get("private-token")).toBe(TOKEN);
        return reply(info);
      }),
    );
    const result = await fetchComments(gitlab, TOKEN, "2026-12-01T00:00:00Z");
    expect(bodies).toHaveLength(2);
    expect(bodies[0]?.query).toContain("issues");
    expect(bodies[0]?.query).toContain("UPDATED_ASC");
    expect(bodies[0]?.query).not.toMatch(/mutation/i);
    expect(bodies[1]?.query).toContain("mergeRequests");
    expect(bodies[0]?.variables["path"]).toBe("group/project");
    expect(bodies[0]?.variables["since"]).toBe("2026-12-01T00:00:00Z");
    expect(result.status).toBe("done");
    expect(result.next).toBe("2026-12-12T00:00:00Z");
    expect(Object.fromEntries(result.refs)).toEqual({
      "gitlab:gitlab.com/group/project#1": ["gitlab:gitlab.com/group/project!4"],
      "gitlab:gitlab.com/group/project!4": ["gitlab:gitlab.com/group/project#1"],
    });
  });

  it("何も読めなければ位置は入力のまま", async () => {
    server.use(http.post(GITLAB_GRAPHQL, gitlabReply([], [])));
    const result = await fetchComments(gitlab, TOKEN, "2026-12-01T00:00:00Z");
    expect(result).toEqual({ refs: new Map(), next: "2026-12-01T00:00:00Z", status: "done" });
  });

  it("ページの上限は2系列で合わせて数え、課題を先に読む", async () => {
    const order: string[] = [];
    server.use(
      http.post(GITLAB_GRAPHQL, async (info) => {
        const body = (await info.request.clone().json()) as GraphqlBody;
        order.push(body.query.includes("mergeRequests") ? "mr" : "issue");
        return gitlabReply(
          [{ iid: 1, updatedAt: "2026-12-10T00:00:00Z", notes: [note("#2")] }],
          [{ iid: 3, updatedAt: "2026-12-11T00:00:00Z", notes: [note("#2")] }],
          { issues: true, merges: true },
        )(info);
      }),
    );
    const result = await fetchComments(gitlab, TOKEN, null);
    expect(order).toHaveLength(20);
    expect(order[0]).toBe("issue");
    expect(order.filter((o) => o === "issue").length).toBeGreaterThan(0);
    expect(order.filter((o) => o === "mr").length).toBeGreaterThan(0);
    expect(result.status).toBe("partial");
    // 両方で止まったときは、古い方
    expect(result.next).toBe("2026-12-10T00:00:00Z");
  });

  it("429 は SourceFailure(rateLimit)で、文は入らない", async () => {
    server.use(
      http.post(GITLAB_GRAPHQL, () => HttpResponse.json({ message: SECRET_TEXT }, { status: 429 })),
    );
    const failure = await failureOf(fetchComments(gitlab, TOKEN, null));
    expect(failure.error.kind).toBe("rateLimit");
    expect(JSON.stringify(failure.error)).not.toContain(SECRET_TEXT);
  });

  it("別のホストへのリダイレクトはたどらない", async () => {
    const evil: Request[] = [];
    server.use(
      http.post(
        GITLAB_GRAPHQL,
        () => new HttpResponse(null, { status: 307, headers: { Location: "https://evil.test/x" } }),
      ),
      http.post("https://evil.test/x", ({ request }) => {
        evil.push(request.clone());
        return HttpResponse.json({});
      }),
    );
    const failure = await failureOf(fetchComments(gitlab, TOKEN, null));
    expect(failure.error.kind).toBe("redirect");
    expect(evil).toHaveLength(0);
  });
});

describe("バックログの失敗と文の扱い", () => {
  it("通信の失敗は SourceFailure(network)", async () => {
    server.use(http.get(BACKLOG_ACTIVITIES, () => HttpResponse.error()));
    const failure = await failureOf(fetchComments(backlog, TOKEN, null));
    expect(failure.error.kind).toBe("network");
    expect(JSON.stringify(failure.error)).not.toContain(TOKEN);
  });

  it("結果にコメントの文が入らない", async () => {
    server.use(
      http.get(BACKLOG_ACTIVITIES, () =>
        HttpResponse.json([activity(1, 1, `PROJ-2 ${SECRET_TEXT}`)]),
      ),
    );
    const result = await fetchComments(backlog, TOKEN, null);
    expect(JSON.stringify([...result.refs])).not.toContain(SECRET_TEXT);
    expect(JSON.stringify(result)).not.toContain(SECRET_TEXT);
  });
});
