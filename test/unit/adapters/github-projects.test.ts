import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { fetchGithubProjects } from "../../../src/adapters/github-projects";
import type { Task } from "../../../src/core/types";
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

  it("課題をタスクにする。下書きは除き、日付は Projects の値", async () => {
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
          [node(1), node(3, { content: { __typename: "DraftIssue", title: "d" } }), closed, "x"],
          null,
        ),
      ),
    );
    const { tasks } = await fetchGithubProjects(org, TOKEN, { since: null });
    expect(tasks).toHaveLength(2);
    expect(tasks[0]).toEqual({
      closedAt: null,
      id: "github:github.com/acme/app#1",
      kind: "issue",
      service: "github",
      title: "課題 1",
      status: "open",
      closed: false,
      assignee: "taro",
      start: "2026-12-01",
      due: "2026-12-20",
      url: "https://github.com/acme/app/issues/1",
      updatedAt: "2026-12-10T05:00:00Z",
      refs: [],
      commentRefs: [],
      review: null,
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

function pull(n: number, state: string, isDraft: boolean, repo = "acme/app") {
  return {
    content: {
      __typename: "PullRequest",
      number: n,
      title: `PR ${String(n)}`,
      state,
      isDraft,
      url: `https://github.com/${repo}/pull/${String(n)}`,
      updatedAt: "2026-12-10T05:00:00Z",
      assignees: { nodes: [{ login: "taro" }] },
      repository: { nameWithOwner: repo },
    },
    startV: { date: "2026-12-01" },
    dueV: { date: "2026-12-20" },
  };
}

describe("GitHub Projects のプルリクエスト(FR-004、FR-005)", () => {
  it("PullRequest を出し、DraftIssue を除く。日付は使わない", async () => {
    server.use(
      http.post(GRAPHQL, () =>
        reply(
          "organization",
          [pull(2, "OPEN", false), node(3, { content: { __typename: "DraftIssue", title: "d" } })],
          null,
        ),
      ),
    );
    const { tasks } = await fetchGithubProjects(org, TOKEN, { since: null });
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({
      id: "github:github.com/acme/app#2",
      kind: "pull_request",
      service: "github",
      title: "PR 2",
      status: "open",
      closed: false,
      start: null,
      due: null,
      url: "https://github.com/acme/app/pull/2",
    });
  });

  it.each([
    ["OPEN", false, "open", false],
    ["OPEN", true, "draft", false],
    ["CLOSED", false, "closed", true],
    ["CLOSED", true, "closed", true],
    ["MERGED", false, "merged", true],
    ["MERGED", true, "merged", true],
    ["WEIRD", false, "不明", false],
  ] as const)("%s(isDraft=%s)は %s、closed=%s", async (state, isDraft, status, closed) => {
    server.use(http.post(GRAPHQL, () => reply("organization", [pull(5, state, isDraft)], null)));
    const { tasks } = await fetchGithubProjects(org, TOKEN, { since: null });
    expect(tasks[0]).toMatchObject({ kind: "pull_request", status, closed });
  });

  it("リポジトリの取得元と同じ id と状態になる", async () => {
    server.use(http.post(GRAPHQL, () => reply("organization", [pull(9, "MERGED", false)], null)));
    const { tasks } = await fetchGithubProjects(org, TOKEN, { since: null });
    server.use(
      http.get("https://api.github.com/repos/acme/app/issues", () =>
        HttpResponse.json([
          {
            number: 9,
            title: "PR 9",
            state: "closed",
            pull_request: { merged_at: "2026-12-09T00:00:00Z" },
            html_url: "https://github.com/acme/app/pull/9",
            updated_at: "2026-12-10T05:00:00Z",
          },
        ]),
      ),
    );
    const { fetchGithub } = await import("../../../src/adapters/github");
    const repo = await fetchGithub(makeSource("github", "https://github.com/acme/app"), TOKEN, {
      since: null,
    });
    const pick = (t?: Task) =>
      t && { id: t.id, kind: t.kind, status: t.status, closed: t.closed, url: t.url };
    expect(pick(tasks[0])).toEqual(pick(repo.tasks[0]));
  });

  it("query に PullRequest の項目を含み、mutation を含まない", async () => {
    const bodies: Body[] = [];
    server.use(
      http.post(GRAPHQL, async ({ request }) => {
        bodies.push((await request.json()) as Body);
        return reply("organization", [], null);
      }),
    );
    await fetchGithubProjects(org, TOKEN, { since: null });
    expect(bodies[0]?.query).toContain("... on PullRequest");
    expect(bodies[0]?.query).not.toMatch(/mutation/i);
  });
});

describe("GitHub Projects の参照(FR-001)", () => {
  it("題名と本文から refs を作り、本文を query で頼む", async () => {
    const bodies: Body[] = [];
    server.use(
      http.post(GRAPHQL, async ({ request }) => {
        bodies.push((await request.json()) as Body);
        const base = node(1);
        return reply(
          "organization",
          [{ ...base, content: { ...base.content, body: "refs #2 and PROJ-3" } }],
          null,
        );
      }),
    );
    const { tasks } = await fetchGithubProjects(org, TOKEN, { since: null });
    expect(bodies[0]?.query).toContain("body");
    expect(tasks[0]?.refs).toEqual(["github:github.com/acme/app#2", "backlog-key:PROJ-3"]);
    expect(tasks[0]?.commentRefs).toEqual([]);
  });
});

describe("GitHub Projects の PR の状態(FR-009)", () => {
  const pr = (n: number, over: Record<string, unknown> = {}) => {
    const base = node(n);
    return {
      ...base,
      content: {
        ...base.content,
        __typename: "PullRequest",
        isDraft: false,
        url: `https://github.com/acme/app/pull/${String(n)}`,
        latestOpinionatedReviews: { nodes: [{ state: "APPROVED" }] },
        commits: { nodes: [{ commit: { statusCheckRollup: { state: "FAILURE" } } }] },
        mergeable: "CONFLICTING",
        ...over,
      },
    };
  };

  it("同じ呼び出しの query に状態の項目を足し、呼び出しは増えない", async () => {
    const bodies: Body[] = [];
    server.use(
      http.post(GRAPHQL, async ({ request }) => {
        bodies.push((await request.json()) as Body);
        return reply("organization", [pr(7), node(1)], null);
      }),
    );
    const result = await fetchGithubProjects(org, TOKEN, { since: null });
    expect(bodies).toHaveLength(1);
    expect(bodies[0]?.query).toContain("latestOpinionatedReviews");
    expect(bodies[0]?.query).toContain("statusCheckRollup");
    expect(result.reviews?.failed).toBe(false);
    expect(result.reviews?.states?.get("github:github.com/acme/app#7")).toEqual({
      approval: "approved",
      ci: "failure",
      conflict: true,
    });
    expect(result.reviews?.states?.size).toBe(1);
  });

  it("状態のページは別に数えず、items のページの上限に従う", async () => {
    let calls = 0;
    server.use(
      http.post(GRAPHQL, () => {
        calls += 1;
        return reply("organization", [pr(calls)], `c${String(calls)}`);
      }),
    );
    const result = await fetchGithubProjects(org, TOKEN, { since: null });
    expect(calls).toBe(20);
    expect(result.complete).toBe(false);
    expect(result.reviews?.keepMissing).toBe(true);
  });

  it("全部取り直しの途中は、今回読んでいないものの前の値を残す", async () => {
    server.use(http.post(GRAPHQL, () => reply("organization", [pr(1)], null)));
    const result = await fetchGithubProjects(org, TOKEN, {
      since: null,
      refetch: { resume: null },
    });
    expect(result.reviews?.keepMissing).toBe(true);
  });

  it("状態の項目が読めない PR は states に入れない", async () => {
    server.use(
      http.post(GRAPHQL, () => reply("organization", [pr(1, { mergeable: undefined })], null)),
    );
    const result = await fetchGithubProjects(org, TOKEN, { since: null });
    expect(result.tasks).toHaveLength(1);
    expect(result.reviews?.states?.size).toBe(0);
  });
});

describe("GitHub Projects の完了日(FR-006)", () => {
  const closed = (n: number, closedAt: unknown, state = "CLOSED") => {
    const base = node(n);
    return {
      ...base,
      content: { ...(base.content as Record<string, unknown>), state, closedAt },
    };
  };

  it("closed の課題は GraphQL の closedAt の日付の部分を取り、問い合わせの項目に closedAt を含める", async () => {
    const bodies: Body[] = [];
    server.use(
      http.post(GRAPHQL, async ({ request }) => {
        bodies.push((await request.json()) as Body);
        return reply(
          "organization",
          [
            closed(1, "2026-12-10T23:30:00Z"),
            node(2),
            closed(3, null),
            closed(4, "2026-02-30T00:00:00Z"),
            closed(5, 123),
            closed(6, "2026-12-10T00:00:00Z", "OPEN"),
          ],
          null,
        );
      }),
    );
    const { tasks } = await fetchGithubProjects(org, TOKEN, { since: null });
    expect(tasks.map((t) => t.closedAt)).toEqual(["2026-12-10", null, null, null, null, null]);
    expect(bodies).toHaveLength(1);
    expect(bodies[0]?.query).toContain("closedAt");
  });

  it("プルリクエストの closedAt はいつも null", async () => {
    const pull = {
      content: {
        __typename: "PullRequest",
        number: 9,
        title: "PR",
        state: "MERGED",
        closedAt: "2026-12-10T00:00:00Z",
        url: "https://github.com/acme/app/pull/9",
        updatedAt: "2026-12-10T05:00:00Z",
        repository: { nameWithOwner: "acme/app" },
      },
    };
    server.use(http.post(GRAPHQL, () => reply("organization", [pull], null)));
    const { tasks } = await fetchGithubProjects(org, TOKEN, { since: null });
    expect(tasks.map((t) => t.closedAt)).toEqual([null]);
  });
});
