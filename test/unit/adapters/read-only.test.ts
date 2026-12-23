// FR-011、constitution II: 外部のサービスへは、取得の GET と GraphQL の query だけを送る。
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { fetchSource } from "../../../src/adapters";
import { makeSource, useMsw } from "../../helpers/msw";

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
});
