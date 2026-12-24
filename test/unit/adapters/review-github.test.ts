import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { fetchGithubReviews, toGithubReview } from "../../../src/adapters/review-github";
import { makeSource, useMsw } from "../../helpers/msw";

const server = useMsw();
const TOKEN = "github-test-token";
const GRAPHQL = "https://api.github.com/graphql";
const repo = makeSource("github", "https://github.com/acme/app");
const ID = (n: number) => `github:github.com/acme/app#${String(n)}`;

interface Body {
  query: string;
  variables: Record<string, unknown>;
}

function pull(
  number: number,
  over: { reviews?: string[]; rollup?: string | null; mergeable?: string } = {},
) {
  const rollup = over.rollup === undefined ? "SUCCESS" : over.rollup;
  return {
    number,
    latestOpinionatedReviews: { nodes: (over.reviews ?? []).map((state) => ({ state })) },
    commits: {
      nodes: [{ commit: { statusCheckRollup: rollup === null ? null : { state: rollup } } }],
    },
    mergeable: over.mergeable ?? "MERGEABLE",
  };
}

function reply(nodes: unknown[], endCursor: string | null) {
  return HttpResponse.json({
    data: {
      repository: {
        pullRequests: { pageInfo: { hasNextPage: endCursor !== null, endCursor }, nodes },
      },
    },
  });
}

describe("GitHub(リポジトリ)の PR の状態の呼び方(docs/外部API.md)", () => {
  it("pullRequests(states: OPEN, first: 100, after:) の query だけを POST する", async () => {
    const bodies: Body[] = [];
    server.use(
      http.post(GRAPHQL, async ({ request }) => {
        bodies.push((await request.json()) as Body);
        expect(request.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
        return reply([pull(1)], null);
      }),
    );
    const result = await fetchGithubReviews(repo, TOKEN);
    expect(result.failed).toBe(false);
    expect(bodies).toHaveLength(1);
    const { query, variables } = bodies[0] as Body;
    expect(query).toContain("pullRequests(states: OPEN, first: 100, after: $cursor)");
    expect(query).toContain("latestOpinionatedReviews");
    expect(query).toContain("statusCheckRollup");
    expect(query).not.toMatch(/mutation|reviewDecision/i);
    expect(variables).toMatchObject({ owner: "acme", name: "app", cursor: null });
  });

  it("承認: 要修正が1つでもあれば要修正、なければ承認が1つでもあれば承認済み、どちらもなければ未承認", async () => {
    server.use(
      http.post(GRAPHQL, () =>
        reply(
          [
            pull(1, { reviews: ["APPROVED", "CHANGES_REQUESTED"] }),
            pull(2, { reviews: ["COMMENTED", "APPROVED"] }),
            pull(3, { reviews: ["COMMENTED"] }),
            pull(4),
          ],
          null,
        ),
      ),
    );
    const { states } = await fetchGithubReviews(repo, TOKEN);
    expect([1, 2, 3, 4].map((n) => states?.get(ID(n))?.approval)).toEqual([
      "changes_requested",
      "approved",
      "none",
      "none",
    ]);
  });

  it("CI: SUCCESS、FAILURE と ERROR、PENDING と EXPECTED、statusCheckRollup が null", async () => {
    server.use(
      http.post(GRAPHQL, () =>
        reply(
          ["SUCCESS", "FAILURE", "ERROR", "PENDING", "EXPECTED", null].map((rollup, i) =>
            pull(i + 1, { rollup }),
          ),
          null,
        ),
      ),
    );
    const { states } = await fetchGithubReviews(repo, TOKEN);
    expect([1, 2, 3, 4, 5, 6].map((n) => states?.get(ID(n))?.ci)).toEqual([
      "success",
      "failure",
      "failure",
      "running",
      "running",
      null,
    ]);
  });

  it("競合: CONFLICTING は true、MERGEABLE は false、UNKNOWN は null", async () => {
    server.use(
      http.post(GRAPHQL, () =>
        reply(
          ["CONFLICTING", "MERGEABLE", "UNKNOWN"].map((mergeable, i) => pull(i + 1, { mergeable })),
          null,
        ),
      ),
    );
    const { states } = await fetchGithubReviews(repo, TOKEN);
    expect([1, 2, 3].map((n) => states?.get(ID(n))?.conflict)).toEqual([true, false, null]);
  });

  it("形が読めない PR は、states に入れない", () => {
    expect(toGithubReview({ number: 1 })).toBeNull();
    expect(toGithubReview(null)).toBeNull();
  });

  it("カーソルで続きを読み、取得元ごとに 20 ページで止まって failed を立てる", async () => {
    let calls = 0;
    server.use(
      http.post(GRAPHQL, () => {
        calls += 1;
        return reply([pull(calls)], `c${String(calls)}`);
      }),
    );
    const result = await fetchGithubReviews(repo, TOKEN);
    expect(calls).toBe(20);
    expect(result.failed).toBe(true);
    expect(result.states?.size).toBe(20);
  });

  it("HTTP 200 の errors は失敗。errors の文面をどこにも入れない", async () => {
    server.use(
      http.post(GRAPHQL, () =>
        HttpResponse.json({ data: null, errors: [{ message: "秘密の文面 token-xyz" }] }),
      ),
    );
    const result = await fetchGithubReviews(repo, TOKEN);
    expect(result).toEqual({ states: null, failed: true });
    expect(JSON.stringify(result)).not.toContain("秘密");
  });

  it("429 と通信の失敗は、投げずに失敗を返す", async () => {
    server.use(http.post(GRAPHQL, () => new HttpResponse(null, { status: 429 })));
    expect(await fetchGithubReviews(repo, TOKEN)).toEqual({ states: null, failed: true });
    server.use(http.post(GRAPHQL, () => HttpResponse.error()));
    expect(await fetchGithubReviews(repo, TOKEN)).toEqual({ states: null, failed: true });
  });
});
