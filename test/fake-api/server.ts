// 偽の API。127.0.0.1 だけで待ち受け、受けた要求を数える。製品のコードにテストのための分岐は入れない。
import http from "node:http";
import type { AddressInfo } from "node:net";

export interface FakeRequest {
  port: number;
  method: string;
  /** パスとクエリ */
  url: string;
  headers: http.IncomingHttpHeaders;
  /** 要求の本文。GraphQL の query を見分けるために使う */
  body: string;
}

export interface FakeResponse {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
  /** 返事を遅らせる(実行中の2回目を試すため) */
  delayMs?: number;
}

/** undefined を返した要求には 404 を返す */
export type FakeHandler = (request: FakeRequest) => FakeResponse | undefined;

export interface FakeApi {
  /** 受けた要求の全部。通信0回の確認に使う */
  readonly requests: readonly FakeRequest[];
  /** 条件に合う要求の数。呼び出しの数を確かめる(FR-004、SC-003) */
  count(predicate?: (request: FakeRequest) => boolean): number;
  close(): Promise<void>;
}

function listen(server: http.Server, port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      resolve((server.address() as AddressInfo).port);
    });
  });
}

function send(res: http.ServerResponse, response: FakeResponse | undefined): void {
  const status = response?.status ?? 404;
  res.writeHead(status, { "content-type": "application/json", ...response?.headers });
  res.end(JSON.stringify(response?.body ?? {}));
}

/** 渡したポートごとに1つ立てる。handler がなければ、どの要求にも 404 を返す */
export async function startFakeApi(
  ports: readonly number[],
  handler: FakeHandler = () => undefined,
): Promise<FakeApi> {
  const requests: FakeRequest[] = [];
  const servers = await Promise.all(
    ports.map(async (wanted) => {
      const server = http.createServer((req, res) => {
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => chunks.push(chunk));
        req.on("end", () => {
          const request: FakeRequest = {
            port: wanted,
            method: req.method ?? "",
            url: req.url ?? "",
            headers: req.headers,
            body: Buffer.concat(chunks).toString("utf8"),
          };
          requests.push(request);
          const response = handler(request);
          if (response?.delayMs !== undefined) {
            setTimeout(() => {
              send(res, response);
            }, response.delayMs);
          } else {
            send(res, response);
          }
        });
      });
      await listen(server, wanted);
      return server;
    }),
  );
  return {
    requests,
    count: (predicate = () => true) => requests.filter(predicate).length,
    close: () =>
      Promise.all(
        servers.map(
          (server) =>
            new Promise<void>((resolve) => {
              server.closeAllConnections();
              server.close(() => {
                resolve();
              });
            }),
        ),
      ).then(() => undefined),
  };
}

/** GitHub の課題 API の返事の1件(アダプターが読む項目だけ) */
export function githubIssue(
  repo: string,
  number: number,
  title: string,
  options: { closedAt?: string | null } = {},
) {
  return {
    number,
    title,
    state: options.closedAt === undefined ? "open" : "closed",
    // 完了日の口。渡さなければ項目を付けない(応答に項目がない場合を作れる)
    ...(options.closedAt === undefined ? {} : { closed_at: options.closedAt }),
    assignee: null,
    milestone: null,
    html_url: `https://github.com/${repo}/issues/${String(number)}`,
    updated_at: "2026-12-20T00:00:00Z",
  };
}

const FAKE_UPDATED = "2026-12-20T00:00:00Z";

/** GitHub の課題 API が返す、プルリクエストの1件(`pull_request` 付きの課題)。`mergedAt` があればマージ済み */
export function githubPullRequest(
  repo: string,
  number: number,
  title: string,
  options: { state?: "open" | "closed"; draft?: boolean; mergedAt?: string | null } = {},
) {
  return {
    ...githubIssue(repo, number, title),
    state: options.state ?? "open",
    draft: options.draft ?? false,
    pull_request: { merged_at: options.mergedAt ?? null },
    updated_at: FAKE_UPDATED,
  };
}

/** 期限つきのマイルストーンがある GitHub の課題 */
export function githubIssueWithMilestone(
  repo: string,
  number: number,
  title: string,
  dueOn: string,
  options: { closedAt?: string | null } = {},
) {
  return { ...githubIssue(repo, number, title, options), milestone: { due_on: dueOn } };
}

/** GitLab の課題 API の返事の1件 */
export function gitlabIssue(
  path: string,
  iid: number,
  title: string,
  dueDate: string | null = null,
  options: { closedAt?: string | null } = {},
) {
  return {
    iid,
    title,
    state: options.closedAt === undefined ? "opened" : "closed",
    ...(options.closedAt === undefined ? {} : { closed_at: options.closedAt }),
    assignee: null,
    due_date: dueDate,
    web_url: `https://gitlab.example/${path}/-/issues/${String(iid)}`,
    updated_at: FAKE_UPDATED,
  };
}

/** GitLab のマージリクエスト API の返事の1件。`state` は `opened`、`closed`、`locked`、`merged` */
export function gitlabMergeRequest(
  path: string,
  iid: number,
  title: string,
  options: { state?: "opened" | "closed" | "locked" | "merged"; draft?: boolean } = {},
) {
  return {
    iid,
    title,
    state: options.state ?? "opened",
    draft: options.draft ?? false,
    assignee: null,
    web_url: `https://gitlab.example/${path}/-/merge_requests/${String(iid)}`,
    updated_at: FAKE_UPDATED,
  };
}

/** GitHub Projects(GraphQL)の項目の1件。`PullRequest`、`DraftIssue`、`Issue` を作れる */
export function githubProjectsItem(
  repo: string,
  number: number,
  title: string,
  content:
    | { type: "PullRequest"; state: "OPEN" | "CLOSED" | "MERGED"; isDraft?: boolean }
    | { type: "DraftIssue" }
    | { type: "Issue"; state: "OPEN" | "CLOSED"; closedAt?: string | null },
) {
  if (content.type === "DraftIssue") {
    return { content: { __typename: "DraftIssue", title, updatedAt: FAKE_UPDATED } };
  }
  const segment = content.type === "PullRequest" ? "pull" : "issues";
  return {
    content: {
      __typename: content.type,
      number,
      title,
      state: content.state,
      ...(content.type === "PullRequest" ? { isDraft: content.isDraft ?? false } : {}),
      ...(content.type === "Issue" && content.closedAt !== undefined
        ? { closedAt: content.closedAt }
        : {}),
      url: `https://github.com/${repo}/${segment}/${String(number)}`,
      updatedAt: FAKE_UPDATED,
      repository: { nameWithOwner: repo },
    },
  };
}

/** 状態の GraphQL の項目の作り方。CI は `statusCheckRollup.state`(null なら CI なし)、`mergeable` は `MERGEABLE`、`CONFLICTING`、`UNKNOWN` */
export interface FakeGithubReview {
  /** `latestOpinionatedReviews` の `state`。例: `APPROVED`、`CHANGES_REQUESTED` */
  reviews?: string[];
  rollup?: "SUCCESS" | "FAILURE" | "ERROR" | "PENDING" | "EXPECTED" | null;
  mergeable?: "MERGEABLE" | "CONFLICTING" | "UNKNOWN";
}

/** GitHub の `pullRequests` の1件(状態の query が読む項目だけ) */
export function githubReviewNode(number: number, options: FakeGithubReview = {}) {
  const rollup = options.rollup ?? null;
  return {
    number,
    latestOpinionatedReviews: { nodes: (options.reviews ?? []).map((state) => ({ state })) },
    commits: {
      nodes: [{ commit: { statusCheckRollup: rollup === null ? null : { state: rollup } } }],
    },
    mergeable: options.mergeable ?? "MERGEABLE",
  };
}

/** GitHub の状態の GraphQL への返事(1ページだけ) */
export function githubReviewsReply(nodes: unknown[]): FakeResponse {
  return {
    status: 200,
    body: {
      data: {
        repository: {
          pullRequests: { pageInfo: { hasNextPage: false, endCursor: null }, nodes },
        },
      },
    },
  };
}

export interface FakeGitlabReview {
  /** `reviewers` の `reviewState`。例: `REQUESTED_CHANGES` */
  reviewStates?: string[];
  approvedBy?: number;
  /** `headPipeline.status`。null なら CI なし */
  pipeline?: string | null;
  conflicts?: boolean;
}

/** GitLab の `mergeRequests` の1件(状態の query が読む項目だけ) */
export function gitlabReviewNode(iid: number, options: FakeGitlabReview = {}) {
  const pipeline = options.pipeline ?? null;
  return {
    iid: String(iid),
    reviewers: {
      nodes: (options.reviewStates ?? []).map((reviewState) => ({
        mergeRequestInteraction: { reviewState },
      })),
    },
    approvedBy: { nodes: Array.from({ length: options.approvedBy ?? 0 }, () => ({ id: "1" })) },
    headPipeline: pipeline === null ? null : { status: pipeline },
    conflicts: options.conflicts ?? false,
  };
}

/** GitLab の状態の GraphQL への返事(1ページだけ) */
export function gitlabReviewsReply(nodes: unknown[]): FakeResponse {
  return {
    status: 200,
    body: {
      data: {
        project: { mergeRequests: { pageInfo: { hasNextPage: false, endCursor: null }, nodes } },
      },
    },
  };
}

/** HTTP 200 でも本文の `errors` に失敗を入れる返事(GraphQL の失敗) */
export const GRAPHQL_ERRORS: FakeResponse = {
  status: 200,
  body: { data: null, errors: [{ message: "e2e-secret-graphql-message" }] },
};

/** 状態の GraphQL か(GitLab のコメントの GraphQL と見分ける) */
export function isReviewQuery(request: FakeRequest): boolean {
  if (request.method !== "POST" || request.url !== "/api/graphql") return false;
  return (
    request.body.includes("pullRequests(states: OPEN") ||
    request.body.includes("mergeRequests(state: opened")
  );
}

// --- 呼び出しの上限(specs/006-rate-limit-handling) ---

export type FakeService = "backlog" | "github" | "gitlab";

export interface FakeRateLimitHeaders {
  /** 残りの数 */
  remaining?: number | string;
  /** 待つ秒数(`retry-after`) */
  retryAfterSeconds?: number | string;
  /** 戻る時刻(エポック秒) */
  resetEpochSeconds?: number | string;
}

const RATE_LIMIT_NAMES: Record<FakeService, { remaining: string; reset: string }> = {
  github: { remaining: "x-ratelimit-remaining", reset: "x-ratelimit-reset" },
  gitlab: { remaining: "ratelimit-remaining", reset: "ratelimit-reset" },
  backlog: { remaining: "x-ratelimit-remaining", reset: "x-ratelimit-reset" },
};

/** サービスごとの名前で、残りの数、待つ秒数、戻る時刻のヘッダーを作る */
export function rateLimitHeaders(
  service: FakeService,
  options: FakeRateLimitHeaders,
): Record<string, string> {
  const names = RATE_LIMIT_NAMES[service];
  const headers: Record<string, string> = {};
  if (options.remaining !== undefined) headers[names.remaining] = String(options.remaining);
  if (options.resetEpochSeconds !== undefined)
    headers[names.reset] = String(options.resetEpochSeconds);
  if (options.retryAfterSeconds !== undefined) {
    headers["retry-after"] = String(options.retryAfterSeconds);
  }
  return headers;
}

/** 返事に、上限のヘッダーを足す。残り 0 の成功の返事は `withRateLimit(response, service, { remaining: 0 })` */
export function withRateLimit(
  response: FakeResponse,
  service: FakeService,
  options: FakeRateLimitHeaders,
): FakeResponse {
  return {
    ...response,
    headers: { ...response.headers, ...rateLimitHeaders(service, options) },
  };
}

/** 429 の返事 */
export function tooManyRequests(
  service: FakeService,
  options: FakeRateLimitHeaders = {},
): FakeResponse {
  return {
    status: 429,
    body: { message: "rate limited" },
    headers: rateLimitHeaders(service, options),
  };
}

/** 上限の 403(残りが 0 か、待つ秒数つき)。`options` を渡さなければ残り 0 */
export function rateLimitedForbidden(
  service: FakeService,
  options: FakeRateLimitHeaders = { remaining: 0 },
): FakeResponse {
  return {
    status: 403,
    body: { message: "rate limited" },
    headers: rateLimitHeaders(service, options),
  };
}

/** 上限でない 403(権限不足)。残りがあるヘッダーを付け、待つ秒数は付けない */
export function plainForbidden(service: FakeService): FakeResponse {
  return {
    status: 403,
    body: { message: "forbidden" },
    headers: rateLimitHeaders(service, { remaining: 100 }),
  };
}

export interface FakeRule {
  /** 要求がこの規則に当たるか。サービスとページは、ポート、パス、クエリ、本文から決める */
  match: (request: FakeRequest) => boolean;
  /** 返す内容。数字ならその順に返す(呼び出しごとに変える) */
  response: FakeResponse | ((request: FakeRequest, index: number) => FakeResponse);
}

/** 上から順に調べ、最初に当たった規則で返す。当たらなければ undefined(404)。規則ごとに当たった回数を数える */
export function scripted(rules: readonly FakeRule[]): FakeHandler {
  const hits = rules.map(() => 0);
  return (request) => {
    const index = rules.findIndex((rule) => rule.match(request));
    const rule = rules[index];
    if (rule === undefined) return undefined;
    const hit = hits[index] ?? 0;
    hits[index] = hit + 1;
    return typeof rule.response === "function" ? rule.response(request, hit) : rule.response;
  };
}
