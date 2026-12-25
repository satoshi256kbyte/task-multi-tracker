// 残りが 0 になったら、その取得元の次のページ、コメント、状態を呼ばない(FR-004、SC-003)。
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { fetchBacklog, fetchBacklogComments } from "../../../src/adapters/backlog";
import { CallMeter } from "../../../src/adapters/http";
import { fetchComments } from "../../../src/adapters/comments";
import { fetchGithub } from "../../../src/adapters/github";
import { fetchGithubProjects } from "../../../src/adapters/github-projects";
import { fetchGitlab } from "../../../src/adapters/gitlab";
import { fetchSource } from "../../../src/adapters";
import { fetchGithubReviews } from "../../../src/adapters/review-github";
import { fetchGitlabReviews } from "../../../src/adapters/review-gitlab";
import { makeSource, useMsw } from "../../helpers/msw";

const server = useMsw();
const TOKEN = "stop-test-token";
const EMPTY = { "x-ratelimit-remaining": "0" };
const GITLAB_EMPTY = { "ratelimit-remaining": "0" };

const backlog = makeSource("backlog", "https://example.backlog.com/projects/PROJ");
const BACKLOG = "https://example.backlog.com/api/v2";
const github = makeSource("github", "https://github.com/org/repo");
const GITHUB_ISSUES = "https://api.github.com/repos/org/repo/issues";
const GRAPHQL = "https://api.github.com/graphql";
const gitlab = makeSource("gitlab", "https://gitlab.com/group/project");
const GITLAB = "https://gitlab.com/api/v4/projects/group%2Fproject";
const GITLAB_GRAPHQL = "https://gitlab.com/api/graphql";
const projects = makeSource("github", "https://github.com/orgs/acme/projects/3");

function counter(): { n: number } {
  return { n: 0 };
}

function backlogIssue(n: number) {
  return {
    issueKey: `PROJ-${String(n)}`,
    summary: `課題 ${String(n)}`,
    status: { id: 1, name: "未対応" },
    updated: "2026-12-10T05:00:00Z",
  };
}

function backlogIssues(count: number) {
  return Array.from({ length: count }, (_, i) => backlogIssue(i + 1));
}

function ghIssue(n: number) {
  return {
    number: n,
    title: `課題 ${String(n)}`,
    state: "open",
    html_url: `https://github.com/org/repo/issues/${String(n)}`,
    updated_at: "2026-12-10T05:00:00Z",
  };
}

function glIssue(n: number) {
  return {
    iid: n,
    title: `課題 ${String(n)}`,
    state: "opened",
    web_url: `https://gitlab.com/group/project/-/issues/${String(n)}`,
    updated_at: "2026-12-10T05:00:00Z",
  };
}

const NEXT_LINK = `<${GITHUB_ISSUES}?page=2>; rel="next"`;

describe("Backlog: 残り 0 で次のページを呼ばない", () => {
  const useProject = () => {
    server.use(http.get(`${BACKLOG}/projects/PROJ`, () => HttpResponse.json({ id: 7 })));
  };

  it("課題のページの残りが 0 なら、そのページを使い、次を呼ばず、取りきれていない", async () => {
    useProject();
    const issues = counter();
    server.use(
      http.get(`${BACKLOG}/issues`, () => {
        issues.n += 1;
        return HttpResponse.json(backlogIssues(100), { headers: EMPTY });
      }),
    );
    const meter = new CallMeter();
    const result = await fetchBacklog(backlog, TOKEN, { since: null, meter });
    expect(issues.n).toBe(1);
    expect(result.tasks).toHaveLength(100);
    expect(result.complete).toBe(false);
    expect(result.next).toBe("2");
    expect(meter.exhausted).toBe(true);
  });

  it("最後のページで残りが 0 なら、取りきれたものとして返す", async () => {
    useProject();
    server.use(
      http.get(`${BACKLOG}/issues`, () => HttpResponse.json(backlogIssues(3), { headers: EMPTY })),
    );
    const result = await fetchBacklog(backlog, TOKEN, { since: null, meter: new CallMeter() });
    expect(result.complete).toBe(true);
    expect(result.next).toBeNull();
  });

  it("コメントは、残りが 0 のページのあと次を呼ばず、途中までとして返す", async () => {
    const calls = counter();
    server.use(
      http.get(`${BACKLOG}/projects/PROJ/activities`, () => {
        calls.n += 1;
        const items = Array.from({ length: 100 }, (_, i) => ({
          id: i + 1,
          project: { projectKey: "PROJ" },
          content: { key_id: 1, comment: { content: "コメント" } },
        }));
        return HttpResponse.json(items, { headers: EMPTY });
      }),
    );
    const result = await fetchBacklogComments(backlog, TOKEN, null, new CallMeter());
    expect(calls.n).toBe(1);
    expect(result.status).toBe("partial");
  });

  it("コメントは、始める前に残りが 0 なら、呼ばない", async () => {
    const calls = counter();
    server.use(
      http.get(`${BACKLOG}/projects/PROJ/activities`, () => {
        calls.n += 1;
        return HttpResponse.json([]);
      }),
    );
    const meter = new CallMeter();
    meter.observe(0);
    const result = await fetchBacklogComments(backlog, TOKEN, "5", meter);
    expect(calls.n).toBe(0);
    expect(result).toEqual({ refs: new Map(), next: "5", status: "partial" });
  });
});

describe("GitHub: 残り 0 で次のページ、コメント、状態を呼ばない", () => {
  it("課題のページの残りが 0 なら、次のページを呼ばない", async () => {
    const calls = counter();
    server.use(
      http.get(GITHUB_ISSUES, () => {
        calls.n += 1;
        return HttpResponse.json([ghIssue(1), ghIssue(2)], {
          headers: { ...EMPTY, link: NEXT_LINK },
        });
      }),
    );
    const meter = new CallMeter();
    const result = await fetchGithub(github, TOKEN, { since: null, meter });
    expect(calls.n).toBe(1);
    expect(result.tasks).toHaveLength(2);
    expect(result.complete).toBe(false);
    expect(result.next).not.toBeNull();
  });

  it("最後のページで残りが 0 なら、取りきれたものとして返す", async () => {
    server.use(http.get(GITHUB_ISSUES, () => HttpResponse.json([ghIssue(1)], { headers: EMPTY })));
    const result = await fetchGithub(github, TOKEN, { since: null, meter: new CallMeter() });
    expect(result.complete).toBe(true);
    expect(result.next).toBeNull();
  });

  it("コメントは、残りが 0 のページのあと次を呼ばない", async () => {
    const calls = counter();
    server.use(
      http.get(`${GITHUB_ISSUES}/comments`, () => {
        calls.n += 1;
        return HttpResponse.json([], { headers: { ...EMPTY, link: NEXT_LINK } });
      }),
    );
    const result = await fetchComments(github, TOKEN, null, new CallMeter());
    expect(calls.n).toBe(1);
    expect(result.status).toBe("partial");
  });

  it("課題が残り 0 で終わったら、状態を呼ばず、取れたものは「不明」にして前回の値は残す", async () => {
    const calls = counter();
    server.use(
      http.get(GITHUB_ISSUES, () => HttpResponse.json([ghIssue(1)], { headers: EMPTY })),
      http.post(GRAPHQL, () => {
        calls.n += 1;
        return HttpResponse.json({});
      }),
    );
    const result = await fetchSource(github, TOKEN, { since: null, meter: new CallMeter() });
    expect(calls.n).toBe(0);
    expect(result.complete).toBe(true);
    expect(result.reviews?.keepMissing).toBe(true);
    expect(result.reviews?.failed).toBe(true);
    expect([...(result.reviews?.forget ?? [])]).toEqual(["github:github.com/org/repo#1"]);
  });

  it("課題があとのページを残して止まったら、状態を呼ばず、取れたものも前回のままにする(表の1行目)", async () => {
    const calls = counter();
    server.use(
      http.get(GITHUB_ISSUES, () =>
        HttpResponse.json([ghIssue(1)], { headers: { ...EMPTY, link: NEXT_LINK } }),
      ),
      http.post(GRAPHQL, () => {
        calls.n += 1;
        return HttpResponse.json({});
      }),
    );
    const result = await fetchSource(github, TOKEN, { since: null, meter: new CallMeter() });
    expect(calls.n).toBe(0);
    expect(result.complete).toBe(false);
    expect(result.reviews?.keepMissing).toBe(true);
    expect([...(result.reviews?.forget ?? [])]).toEqual([]);
  });

  it("状態は、残りが 0 のページのあと次を呼ばず、失敗として返す", async () => {
    const calls = counter();
    server.use(
      http.post(GRAPHQL, () => {
        calls.n += 1;
        return HttpResponse.json(
          {
            data: {
              repository: {
                pullRequests: { pageInfo: { hasNextPage: true, endCursor: "c" }, nodes: [] },
              },
            },
          },
          { headers: EMPTY },
        );
      }),
    );
    const result = await fetchGithubReviews(github, TOKEN, new CallMeter());
    expect(calls.n).toBe(1);
    expect(result.failed).toBe(true);
  });

  it("Projects は、残りが 0 のページのあと次を呼ばない", async () => {
    const calls = counter();
    server.use(
      http.post(GRAPHQL, () => {
        calls.n += 1;
        return HttpResponse.json(
          {
            data: {
              organization: {
                projectV2: {
                  items: { pageInfo: { hasNextPage: true, endCursor: "c1" }, nodes: [] },
                },
              },
            },
          },
          { headers: EMPTY },
        );
      }),
    );
    const result = await fetchGithubProjects(projects, TOKEN, {
      since: null,
      meter: new CallMeter(),
    });
    expect(calls.n).toBe(1);
    expect(result.complete).toBe(false);
    expect(result.next).toBe("c1");
  });
});

describe("GitLab: 残り 0 で次のページ、MR、コメント、状態を呼ばない", () => {
  it("課題のページの残りが 0 なら、次のページも MR も呼ばない", async () => {
    const issues = counter();
    const merges = counter();
    server.use(
      http.get(`${GITLAB}/issues`, () => {
        issues.n += 1;
        return HttpResponse.json(
          Array.from({ length: 100 }, (_, i) => glIssue(i + 1)),
          { headers: GITLAB_EMPTY },
        );
      }),
      http.get(`${GITLAB}/merge_requests`, () => {
        merges.n += 1;
        return HttpResponse.json([]);
      }),
    );
    const result = await fetchGitlab(gitlab, TOKEN, { since: null, meter: new CallMeter() });
    expect(issues.n).toBe(1);
    expect(merges.n).toBe(0);
    expect(result.tasks).toHaveLength(100);
    expect(result.complete).toBe(false);
  });

  it("課題の最後のページで残りが 0 なら、MR は呼ばず、取りきれていない", async () => {
    const merges = counter();
    server.use(
      http.get(`${GITLAB}/issues`, () =>
        HttpResponse.json([glIssue(1)], { headers: GITLAB_EMPTY }),
      ),
      http.get(`${GITLAB}/merge_requests`, () => {
        merges.n += 1;
        return HttpResponse.json([]);
      }),
    );
    const result = await fetchGitlab(gitlab, TOKEN, { since: null, meter: new CallMeter() });
    expect(merges.n).toBe(0);
    expect(result.tasks).toHaveLength(1);
    expect(result.complete).toBe(false);
    expect(result.stream).toBe("merge_requests");
  });

  it("MR の最後のページで残りが 0 なら、取りきれたものとして返す", async () => {
    server.use(
      http.get(`${GITLAB}/issues`, () => HttpResponse.json([glIssue(1)])),
      http.get(`${GITLAB}/merge_requests`, () => HttpResponse.json([], { headers: GITLAB_EMPTY })),
    );
    const result = await fetchGitlab(gitlab, TOKEN, { since: null, meter: new CallMeter() });
    expect(result.complete).toBe(true);
  });

  it("コメントは、課題で残りが 0 になったら、MR を読まない", async () => {
    const queries: string[] = [];
    server.use(
      http.post(GITLAB_GRAPHQL, async ({ request }) => {
        const body = (await request.json()) as { query: string };
        queries.push(body.query.includes("mergeRequests(") ? "mr" : "issues");
        return HttpResponse.json(
          {
            data: { project: { issues: { pageInfo: { hasNextPage: false }, nodes: [] } } },
          },
          { headers: GITLAB_EMPTY },
        );
      }),
    );
    const result = await fetchComments(gitlab, TOKEN, "2026-12-01T00:00:00Z", new CallMeter());
    expect(queries).toEqual(["issues"]);
    expect(result.status).toBe("partial");
    expect(result.next).toBe("2026-12-01T00:00:00Z");
  });

  it("状態は、残りが 0 のページのあと次を呼ばず、失敗として返す", async () => {
    const calls = counter();
    server.use(
      http.post(GITLAB_GRAPHQL, () => {
        calls.n += 1;
        return HttpResponse.json(
          {
            data: {
              project: {
                mergeRequests: { pageInfo: { hasNextPage: true, endCursor: "c" }, nodes: [] },
              },
            },
          },
          { headers: GITLAB_EMPTY },
        );
      }),
    );
    const result = await fetchGitlabReviews(gitlab, TOKEN, new CallMeter());
    expect(calls.n).toBe(1);
    expect(result.failed).toBe(true);
  });

  it("課題が残り 0 で止まったら、状態を呼ばない", async () => {
    const calls = counter();
    server.use(
      http.get(`${GITLAB}/issues`, () =>
        HttpResponse.json(
          Array.from({ length: 100 }, (_, i) => glIssue(i + 1)),
          { headers: GITLAB_EMPTY },
        ),
      ),
      http.post(GITLAB_GRAPHQL, () => {
        calls.n += 1;
        return HttpResponse.json({});
      }),
    );
    const result = await fetchSource(gitlab, TOKEN, { since: null, meter: new CallMeter() });
    expect(calls.n).toBe(0);
    expect(result.complete).toBe(false);
    expect(result.reviews?.keepMissing).toBe(true);
  });
});
