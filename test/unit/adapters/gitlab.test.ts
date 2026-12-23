import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { fetchGitlab } from "../../../src/adapters/gitlab";
import { failureOf, makeSource, useMsw } from "../../helpers/msw";

const server = useMsw();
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
      id: "gitlab:gitlab.com/group/sub/project#1",
      service: "gitlab",
      title: "課題 1",
      status: "opened",
      closed: false,
      assignee: "hanako",
      start: null,
      due: "2026-12-20",
      url: "https://gitlab.com/group/sub/project/-/issues/1",
      updatedAt: "2026-12-10T05:00:00Z",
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
