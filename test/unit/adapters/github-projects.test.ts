import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { fetchGithubProjects } from "../../../src/adapters/github-projects";
import { failureOf, makeSource, useMsw } from "../../helpers/msw";

const server = useMsw();
const TOKEN = "github-test-token";
const GRAPHQL = "https://api.github.com/graphql";
const org = makeSource("github", "https://github.com/orgs/acme/projects/3");
const user = makeSource("github", "https://github.com/users/taro/projects/5");

interface Body {
  query: string;
  variables: Record<string, unknown>;
}

function node(n: number, over: Record<string, unknown> = {}) {
  return {
    content: {
      __typename: "Issue",
      number: n,
      title: `課題 ${String(n)}`,
      state: "OPEN",
      url: `https://github.com/acme/app/issues/${String(n)}`,
      updatedAt: "2026-12-10T05:00:00Z",
      assignees: { nodes: [{ login: "taro" }] },
      repository: { nameWithOwner: "acme/app" },
    },
    startV: { date: "2026-12-01" },
    dueV: { date: "2026-12-20" },
    ...over,
  };
}

function reply(owner: "organization" | "user", nodes: unknown[], endCursor: string | null) {
  return HttpResponse.json({
    data: {
      [owner]: {
        projectV2: { items: { pageInfo: { hasNextPage: endCursor !== null, endCursor }, nodes } },
      },
    },
  });
}

describe("GitHub Projects の呼び方(docs/外部API.md)", () => {
  it("query だけの GraphQL を POST し、組織の Projects を取る", async () => {
    const bodies: Body[] = [];
    const seen: Request[] = [];
    server.use(
      http.post(GRAPHQL, async ({ request }) => {
        seen.push(request.clone());
        bodies.push((await request.json()) as Body);
        return reply("organization", [node(1)], null);
      }),
    );
    const result = await fetchGithubProjects(org, TOKEN, { since: "2026-12-05T00:00:00Z" });
    const body = bodies[0];
    expect(body?.query).toContain("organization(login:");
    expect(body?.query).not.toMatch(/mutation/i);
    expect(body?.variables).toMatchObject({
      login: "acme",
      number: 3,
      start: "Start date",
      due: "Target date",
      cursor: null,
    });
    expect(seen[0]?.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
    expect(result.complete).toBe(true);
  });

  it("個人の Projects は user を使い、項目名は設定のものを使う", async () => {
    const bodies: Body[] = [];
    server.use(
      http.post(GRAPHQL, async ({ request }) => {
        bodies.push((await request.json()) as Body);
        return reply("user", [], null);
      }),
    );
    await fetchGithubProjects({ ...user, startField: "開始", dueField: "期限" }, TOKEN, {
      since: null,
    });
    expect(bodies[0]?.query).toContain("user(login:");
    expect(bodies[0]?.variables).toMatchObject({
      login: "taro",
      number: 5,
      start: "開始",
      due: "期限",
    });
  });

  it("課題だけをタスクにする。プルリクエストと下書きは除き、日付は Projects の値", async () => {
    const closed = {
      content: {
        __typename: "Issue",
        number: 4,
        title: "閉じた課題",
        state: "CLOSED",
        url: "https://github.com/acme/app/issues/4",
        updatedAt: "2026-12-11T00:00:00Z",
        assignees: { nodes: [] },
        repository: { nameWithOwner: "acme/app" },
      },
      startV: null,
      dueV: {},
    };
    server.use(
      http.post(GRAPHQL, () =>
        reply(
          "organization",
          [
            node(1),
            node(2, { content: { __typename: "PullRequest", number: 2 } }),
            node(3, { content: { __typename: "DraftIssue", title: "d" } }),
            closed,
            "x",
          ],
          null,
        ),
      ),
    );
    const { tasks } = await fetchGithubProjects(org, TOKEN, { since: null });
    expect(tasks).toHaveLength(2);
    expect(tasks[0]).toEqual({
      id: "github:github.com/acme/app#1",
      service: "github",
      title: "課題 1",
      status: "open",
      closed: false,
      assignee: "taro",
      start: "2026-12-01",
      due: "2026-12-20",
      url: "https://github.com/acme/app/issues/1",
      updatedAt: "2026-12-10T05:00:00Z",
    });
    expect(tasks[1]).toMatchObject({
      closed: true,
      status: "closed",
      assignee: null,
      start: null,
      due: null,
    });
  });

  it("endCursor で続け、20ページで止める。差分は取らず毎回全部を取る", async () => {
    const cursors: unknown[] = [];
    server.use(
      http.post(GRAPHQL, async ({ request }) => {
        const body = (await request.json()) as Body;
        cursors.push(body.variables["cursor"]);
        return reply("organization", [node(cursors.length)], `c${String(cursors.length)}`);
      }),
    );
    const result = await fetchGithubProjects(org, TOKEN, { since: "2026-12-05T00:00:00Z" });
    expect(cursors).toHaveLength(20);
    expect(cursors.slice(0, 3)).toEqual([null, "c1", "c2"]);
    expect(result.complete).toBe(false);
    expect(result.next).toBe("c20");
  });

  it.each([
    [401, "auth"],
    [404, "notFound"],
    [429, "rateLimit"],
    [500, "http"],
  ] as const)("%i は %s", async (status, kind) => {
    server.use(http.post(GRAPHQL, () => HttpResponse.json({}, { status })));
    expect((await failureOf(fetchGithubProjects(org, TOKEN, { since: null }))).error.kind).toBe(
      kind,
    );
  });

  it("Projects が見つからなければ notFound、形が違えば invalidResponse", async () => {
    server.use(
      http.post(GRAPHQL, () => HttpResponse.json({ data: { organization: { projectV2: null } } })),
    );
    expect((await failureOf(fetchGithubProjects(org, TOKEN, { since: null }))).error.kind).toBe(
      "notFound",
    );
    server.use(http.post(GRAPHQL, () => HttpResponse.json({ data: 1 })));
    expect((await failureOf(fetchGithubProjects(org, TOKEN, { since: null }))).error.kind).toBe(
      "invalidResponse",
    );
  });

  it("URL の形が違えば invalidResponse", async () => {
    const bad = makeSource("github", "https://github.com/acme/app");
    expect((await failureOf(fetchGithubProjects(bad, TOKEN, { since: null }))).error.kind).toBe(
      "invalidResponse",
    );
  });
});

describe("GitHub Projects の全部取り直し(docs/外部API.md)", () => {
  it("並びは指定せず、覚えた endCursor から続け、止まったときは endCursor を返す", async () => {
    const cursors: unknown[] = [];
    server.use(
      http.post(GRAPHQL, async ({ request }) => {
        const body = (await request.json()) as Body;
        cursors.push(body.variables["cursor"]);
        return reply("organization", [node(cursors.length)], `c${String(cursors.length)}`);
      }),
    );
    const result = await fetchGithubProjects(org, TOKEN, {
      since: null,
      refetch: { resume: "saved" },
    });
    expect(cursors[0]).toBe("saved");
    expect(result.complete).toBe(false);
    expect(result.next).toBe("c20");
  });
});
