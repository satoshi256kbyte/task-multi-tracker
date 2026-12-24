// FR-011、constitution II: 外部のサービスへは、取得の GET と GraphQL の query だけを送る。
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { fetchSource } from "../../../src/adapters";
import { failureOf, makeSource, useMsw } from "../../helpers/msw";

const server = useMsw();

interface Seen {
  method: string;
  path: string;
  body: string;
}

describe("4つのアダプターは取得だけを行う", () => {
  it("更新でも、全部取り直しでも、GET か GraphQL の query の POST だけを受ける", async () => {
    const seen: Seen[] = [];
    const emptyProject = {
      data: {
        organization: {
          projectV2: { items: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } },
        },
      },
    };
    server.use(
      http.all(/.*/, async ({ request }) => {
        const url = new URL(request.url);
        seen.push({ method: request.method, path: url.pathname, body: await request.text() });
        if (url.pathname.endsWith("/graphql")) return HttpResponse.json(emptyProject);
        if (url.pathname.endsWith("/projects/PROJ_A")) return HttpResponse.json({ id: 1 });
        return HttpResponse.json([]);
      }),
    );
    const sources = [
      makeSource("backlog", "https://example.backlog.com/projects/PROJ_A"),
      makeSource("github", "https://github.com/org/repo"),
      makeSource("github", "https://github.com/orgs/acme/projects/3"),
      makeSource("gitlab", "https://gitlab.com/group/project"),
    ];
    for (const source of sources) {
      await fetchSource(source, "T", { since: null });
      await fetchSource(source, "T", { since: "2026-12-05T00:00:00Z" });
      await fetchSource(source, "T", { since: null, refetch: { resume: null } });
    }
    expect(seen.length).toBeGreaterThanOrEqual(12);
    for (const request of seen) {
      if (request.method === "GET") continue;
      expect(request.method).toBe("POST");
      expect(request.path.endsWith("/graphql")).toBe(true);
      expect(request.body).not.toMatch(/mutation/i);
      expect(request.body).toMatch(/query/);
    }
  });

  it("GitHub の PR と GitLab の MR の取得は、GET だけで、query を付ける(FR-012)", async () => {
    const seen: Seen[] = [];
    server.use(
      http.all(/.*/, async ({ request }) => {
        const url = new URL(request.url);
        seen.push({ method: request.method, path: url.pathname, body: await request.text() });
        return HttpResponse.json([]);
      }),
    );
    await fetchSource(makeSource("github", "https://github.com/org/repo"), "T", { since: null });
    await fetchSource(makeSource("gitlab", "https://gitlab.com/group/project"), "T", {
      since: null,
    });
    expect(seen.some((r) => r.path.includes("/issues"))).toBe(true);
    expect(seen.some((r) => r.path.includes("merge_requests"))).toBe(true);
    // 状態の取得(GraphQL の query)は別のテストで確かめる
    for (const request of seen.filter((r) => !r.path.endsWith("/graphql"))) {
      expect(request.method).toBe("GET");
      expect(request.body).toBe("");
    }
  });

  it("PR と MR の状態の取得は、GraphQL の query だけで、トークンを本文に入れない(FR-014)", async () => {
    const seen: Seen[] = [];
    server.use(
      http.all(/.*/, async ({ request }) => {
        const url = new URL(request.url);
        seen.push({ method: request.method, path: url.pathname, body: await request.text() });
        if (url.pathname.endsWith("/graphql")) return HttpResponse.json({ data: null });
        return HttpResponse.json([]);
      }),
    );
    const token = "secret-token-value";
    await fetchSource(makeSource("github", "https://github.com/org/repo"), token, { since: null });
    await fetchSource(makeSource("gitlab", "https://gitlab.com/group/project"), token, {
      since: null,
    });
    const graphql = seen.filter((r) => r.path.endsWith("/graphql"));
    expect(graphql).toHaveLength(2);
    for (const request of graphql) {
      expect(request.method).toBe("POST");
      expect(request.body).toMatch(/^\{"query":"query/);
      expect(request.body).not.toMatch(/mutation/i);
      expect(request.body).not.toContain(token);
    }
  });

  it("取得に失敗しても、エラーにトークンと URL を出さない", async () => {
    server.use(http.all(/.*/, () => HttpResponse.json({ message: "x" }, { status: 500 })));
    const token = "secret-token-value";
    const sources = [
      makeSource("github", "https://github.com/org/repo"),
      makeSource("gitlab", "https://gitlab.com/group/project"),
    ];
    for (const source of sources) {
      const failure = await failureOf(fetchSource(source, token, { since: null }));
      const text = JSON.stringify(failure.error) + failure.message;
      expect(text).not.toContain(token);
      expect(text).not.toContain(source.url);
    }
  });
});
