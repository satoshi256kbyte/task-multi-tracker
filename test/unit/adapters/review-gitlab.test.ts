import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { fetchGitlabReviews, toGitlabReview } from "../../../src/adapters/review-gitlab";
import { makeSource, useMsw } from "../../helpers/msw";

const server = useMsw();
const TOKEN = "gitlab-test-token";
const GRAPHQL = "https://gitlab.com/api/graphql";
const project = makeSource("gitlab", "https://gitlab.com/group/proj");
const ID = (n: number) => `gitlab:gitlab.com/group/proj!${String(n)}`;

interface Body {
  query: string;
  variables: Record<string, unknown>;
}

function mr(
  iid: number,
  over: {
    reviewStates?: string[];
    approvedBy?: number;
    pipeline?: string | null;
    conflicts?: boolean;
  } = {},
) {
  const pipeline = over.pipeline === undefined ? "SUCCESS" : over.pipeline;
  return {
    iid: String(iid),
    reviewers: {
      nodes: (over.reviewStates ?? []).map((reviewState) => ({
        mergeRequestInteraction: { reviewState },
      })),
    },
    approvedBy: { nodes: Array.from({ length: over.approvedBy ?? 0 }, () => ({ id: "x" })) },
    headPipeline: pipeline === null ? null : { status: pipeline },
    conflicts: over.conflicts ?? false,
  };
}

function reply(nodes: unknown[], endCursor: string | null) {
  return HttpResponse.json({
    data: {
      project: {
        mergeRequests: { pageInfo: { hasNextPage: endCursor !== null, endCursor }, nodes },
      },
    },
  });
}

describe("GitLab の MR の状態の呼び方(docs/外部API.md)", () => {
  it("mergeRequests(state: opened, first: 100, after:) の query だけを POST する", async () => {
    const bodies: Body[] = [];
    server.use(
      http.post(GRAPHQL, async ({ request }) => {
        bodies.push((await request.json()) as Body);
        expect(request.headers.get("private-token")).toBe(TOKEN);
        return reply([mr(1)], null);
      }),
    );
    const result = await fetchGitlabReviews(project, TOKEN);
    expect(result.failed).toBe(false);
    const { query, variables } = bodies[0] as Body;
    expect(query).toContain("mergeRequests(state: opened, first: 100, after: $cursor)");
    expect(query).toContain("reviewState");
    expect(query).toContain("approvedBy");
    expect(query).toContain("headPipeline");
    expect(query).not.toMatch(/mutation|\bapproved\b/i);
    expect(variables).toMatchObject({ path: "group/proj", cursor: null });
  });

  it("承認: REQUESTED_CHANGES があれば要修正、なければ approvedBy が1人以上で承認済み、どちらもなければ未承認", async () => {
    server.use(
      http.post(GRAPHQL, () =>
        reply(
          [
            mr(1, { reviewStates: ["REQUESTED_CHANGES"], approvedBy: 1 }),
            mr(2, { approvedBy: 1 }),
            mr(3, { reviewStates: ["REVIEWED"] }),
          ],
          null,
        ),
      ),
    );
    const { states } = await fetchGitlabReviews(project, TOKEN);
    expect([1, 2, 3].map((n) => states?.get(ID(n))?.approval)).toEqual([
      "changes_requested",
      "approved",
      "none",
    ]);
  });

  it("CI: SUCCESS、FAILED、実行前後の状態は running、CANCELED など4つと headPipeline なしは null", async () => {
    const statuses = [
      "SUCCESS",
      "FAILED",
      "CREATED",
      "WAITING_FOR_RESOURCE",
      "PREPARING",
      "WAITING_FOR_CALLBACK",
      "PENDING",
      "RUNNING",
      "SCHEDULED",
      "CANCELED",
      "CANCELING",
      "SKIPPED",
      "MANUAL",
      null,
    ];
    server.use(
      http.post(GRAPHQL, () =>
        reply(
          statuses.map((pipeline, i) => mr(i + 1, { pipeline })),
          null,
        ),
      ),
    );
    const { states } = await fetchGitlabReviews(project, TOKEN);
    expect(statuses.map((_, i) => states?.get(ID(i + 1))?.ci)).toEqual([
      "success",
      "failure",
      "running",
      "running",
      "running",
      "running",
      "running",
      "running",
      "running",
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it("競合は conflicts のまま", async () => {
    server.use(
      http.post(GRAPHQL, () =>
        reply([mr(1, { conflicts: true }), mr(2, { conflicts: false })], null),
      ),
    );
    const { states } = await fetchGitlabReviews(project, TOKEN);
    expect([1, 2].map((n) => states?.get(ID(n))?.conflict)).toEqual([true, false]);
  });

  it("形が読めない MR は、states に入れない", () => {
    expect(toGitlabReview({ iid: "1" })).toBeNull();
    expect(toGitlabReview(undefined)).toBeNull();
  });

  it("20 ページで止まって failed を立てる", async () => {
    let calls = 0;
    server.use(
      http.post(GRAPHQL, () => {
        calls += 1;
        return reply([mr(calls)], `c${String(calls)}`);
      }),
    );
    const result = await fetchGitlabReviews(project, TOKEN);
    expect(calls).toBe(20);
    expect(result.failed).toBe(true);
    expect(result.states?.size).toBe(20);
  });

  it("errors と 429 と通信の失敗は、投げずに失敗を返す", async () => {
    server.use(
      http.post(GRAPHQL, () => HttpResponse.json({ data: null, errors: [{ message: "秘密" }] })),
    );
    expect(await fetchGitlabReviews(project, TOKEN)).toEqual({ states: null, failed: true });
    server.use(http.post(GRAPHQL, () => new HttpResponse(null, { status: 429 })));
    expect(await fetchGitlabReviews(project, TOKEN)).toEqual({ states: null, failed: true });
    server.use(http.post(GRAPHQL, () => HttpResponse.error()));
    expect(await fetchGitlabReviews(project, TOKEN)).toEqual({ states: null, failed: true });
  });
});
