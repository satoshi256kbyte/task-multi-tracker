import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { fetchGithub } from "../../../src/adapters/github";
import { failureOf, makeSource, useMsw } from "../../helpers/msw";

const server = useMsw();
const source = makeSource("github", "https://github.com/org/repo");
const TOKEN = "github-test-token";
const ISSUES = "https://api.github.com/repos/org/repo/issues";

function issue(n: number, over: Record<string, unknown> = {}) {
  return {
    number: n,
    title: `課題 ${String(n)}`,
    state: "open",
    assignee: { login: "taro" },
    milestone: { due_on: "2026-12-20T00:00:00Z" },
    html_url: `https://github.com/org/repo/issues/${String(n)}`,
    updated_at: "2026-12-10T05:00:00Z",
    ...over,
  };
}

describe("GitHub(リポジトリ)の呼び方(docs/外部API.md)", () => {
  it("トークンと版のヘッダーをつけ、全状態の課題を100件ずつ取る", async () => {
    const seen: Request[] = [];
    server.use(
      http.get(ISSUES, ({ request }) => {
        seen.push(request.clone());
        return HttpResponse.json([issue(1)]);
      }),
    );
    const result = await fetchGithub(source, TOKEN, { since: null });
    const url = new URL(seen[0]?.url ?? "");
    expect(url.searchParams.get("state")).toBe("all");
    expect(url.searchParams.get("per_page")).toBe("100");
    expect(url.searchParams.get("page")).toBe("1");
    expect(url.searchParams.has("since")).toBe(false);
    expect(seen[0]?.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
    expect(seen[0]?.headers.get("x-github-api-version")).toBe("2022-11-28");
    expect(seen[0]?.method).toBe("GET");
    expect(result.complete).toBe(true);
  });

  it("課題を共通のタスクに変える。プルリクエストは除く", async () => {
    server.use(
      http.get(ISSUES, () =>
        HttpResponse.json([
          issue(1),
          issue(2, { pull_request: {}, title: "PR" }),
          issue(3, { state: "closed", assignee: null, milestone: null }),
        ]),
      ),
    );
    const { tasks } = await fetchGithub(source, TOKEN, { since: null });
    expect(tasks).toHaveLength(2);
    expect(tasks[0]).toEqual({
      id: "github:github.com/org/repo#1",
      service: "github",
      title: "課題 1",
      status: "open",
      closed: false,
      assignee: "taro",
      start: null,
      due: "2026-12-20",
      url: "https://github.com/org/repo/issues/1",
      updatedAt: "2026-12-10T05:00:00Z",
    });
    expect(tasks[1]).toMatchObject({ closed: true, assignee: null, due: null, status: "closed" });
  });

  it("前回の時刻を since に付ける", async () => {
    let seen: URL | undefined;
    server.use(
      http.get(ISSUES, ({ request }) => {
        seen = new URL(request.url);
        return HttpResponse.json([]);
      }),
    );
    await fetchGithub(source, TOKEN, { since: "2026-12-05T01:02:03.000Z" });
    expect(seen?.searchParams.get("since")).toBe("2026-12-05T01:02:03.000Z");
  });

  it("Link ヘッダーの next をたどり、なくなったら終わる", async () => {
    const pages: string[] = [];
    server.use(
      http.get(ISSUES, ({ request }) => {
        const page = new URL(request.url).searchParams.get("page");
        pages.push(page ?? "");
        return page === "1"
          ? HttpResponse.json([issue(1)], {
              headers: {
                Link: `<${ISSUES}?page=2>; rel="next", <https://api.github.com/x>; rel="last"`,
              },
            })
          : HttpResponse.json([issue(2)]);
      }),
    );
    const result = await fetchGithub(source, TOKEN, { since: null });
    expect(pages).toEqual(["1", "2"]);
    expect(result.tasks).toHaveLength(2);
  });

  it("20ページで止め、取りきれていないと返す", async () => {
    let calls = 0;
    server.use(
      http.get(ISSUES, ({ request }) => {
        calls += 1;
        const page = Number(new URL(request.url).searchParams.get("page") ?? "1");
        return HttpResponse.json([issue(page)], {
          headers: { Link: `<${ISSUES}?page=${String(page + 1)}>; rel="next"` },
        });
      }),
    );
    const result = await fetchGithub(source, TOKEN, { since: null });
    expect(calls).toBe(20);
    expect(result.complete).toBe(false);
    expect(result.next).not.toBeNull();
  });

  it("別のホストの次ページは、通信0回で forbiddenUrl になる", async () => {
    const evil: Request[] = [];
    server.use(
      http.get(ISSUES, () =>
        HttpResponse.json([issue(1)], {
          headers: { Link: '<https://evil.test/page2>; rel="next"' },
        }),
      ),
      http.get("https://evil.test/page2", ({ request }) => {
        evil.push(request.clone());
        return HttpResponse.json([]);
      }),
    );
    const failure = await failureOf(fetchGithub(source, TOKEN, { since: null }));
    expect(failure.error.kind).toBe("forbiddenUrl");
    expect(evil).toHaveLength(0);
  });

  it("GitHub Enterprise Server は /api/v3 を呼ぶ", async () => {
    let seen: string | undefined;
    server.use(
      http.get("https://ghe.example.co.jp/api/v3/repos/org/repo/issues", ({ request }) => {
        seen = request.url;
        return HttpResponse.json([]);
      }),
    );
    await fetchGithub(makeSource("github", "https://ghe.example.co.jp/org/repo"), TOKEN, {
      since: null,
    });
    expect(seen).toContain("/api/v3/repos/org/repo/issues");
  });

  it.each([
    [401, "auth"],
    [403, "auth"],
    [404, "notFound"],
    [429, "rateLimit"],
    [502, "http"],
  ] as const)("%i は %s", async (status, kind) => {
    server.use(http.get(ISSUES, () => HttpResponse.json({}, { status })));
    const failure = await failureOf(fetchGithub(source, TOKEN, { since: null }));
    expect(failure.error).toEqual({ kind, sourceLabel: "repo", status });
  });

  it("返事が配列でなければ invalidResponse", async () => {
    server.use(http.get(ISSUES, () => HttpResponse.json({})));
    expect((await failureOf(fetchGithub(source, TOKEN, { since: null }))).error.kind).toBe(
      "invalidResponse",
    );
  });
});

describe("GitHub(リポジトリ)の全部取り直し(docs/外部API.md「全部取り直すときの並び」)", () => {
  it("作った順の古い順で、since は付けない", async () => {
    let seen: URL | undefined;
    server.use(
      http.get(ISSUES, ({ request }) => {
        seen = new URL(request.url);
        return HttpResponse.json([issue(1)]);
      }),
    );
    await fetchGithub(source, TOKEN, { since: "2026-12-05T00:00:00Z", refetch: { resume: null } });
    expect(seen?.searchParams.get("sort")).toBe("created");
    expect(seen?.searchParams.get("direction")).toBe("asc");
    expect(seen?.searchParams.has("since")).toBe(false);
    expect(seen?.searchParams.get("page")).toBe("1");
  });

  it("20ページで止まったら、最後に取ったページを続きの位置にし、そこから続けられる", async () => {
    server.use(
      http.get(ISSUES, ({ request }) => {
        const page = Number(new URL(request.url).searchParams.get("page") ?? "1");
        return HttpResponse.json([issue(page)], {
          headers: { Link: `<${ISSUES}?page=${String(page + 1)}>; rel="next"` },
        });
      }),
    );
    const result = await fetchGithub(source, TOKEN, { since: null, refetch: { resume: null } });
    expect(result.complete).toBe(false);
    expect(result.next).toBe("20");

    const pages: string[] = [];
    server.use(
      http.get(ISSUES, ({ request }) => {
        const page = new URL(request.url).searchParams.get("page") ?? "";
        pages.push(page);
        return HttpResponse.json([issue(Number(page))], {
          headers: page === "20" ? { Link: `<${ISSUES}?page=21>; rel="next"` } : {},
        });
      }),
    );
    const rest = await fetchGithub(source, TOKEN, { since: null, refetch: { resume: "20" } });
    expect(pages).toEqual(["20", "21"]);
    expect(rest.complete).toBe(true);
    expect(rest.next).toBeNull();
  });
});
