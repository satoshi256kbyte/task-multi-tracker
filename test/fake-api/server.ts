// 偽の API。127.0.0.1 だけで待ち受け、受けた要求を数える。製品のコードにテストのための分岐は入れない。
import http from "node:http";
import type { AddressInfo } from "node:net";

export interface FakeRequest {
  port: number;
  method: string;
  /** パスとクエリ */
  url: string;
  headers: http.IncomingHttpHeaders;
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
        const request: FakeRequest = {
          port: wanted,
          method: req.method ?? "",
          url: req.url ?? "",
          headers: req.headers,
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
      await listen(server, wanted);
      return server;
    }),
  );
  return {
    requests,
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
export function githubIssue(repo: string, number: number, title: string) {
  return {
    number,
    title,
    state: "open",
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
) {
  return { ...githubIssue(repo, number, title), milestone: { due_on: dueOn } };
}

/** GitLab の課題 API の返事の1件 */
export function gitlabIssue(
  path: string,
  iid: number,
  title: string,
  dueDate: string | null = null,
) {
  return {
    iid,
    title,
    state: "opened",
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
    | { type: "Issue"; state: "OPEN" | "CLOSED" },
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
      url: `https://github.com/${repo}/${segment}/${String(number)}`,
      updatedAt: FAKE_UPDATED,
      repository: { nameWithOwner: repo },
    },
  };
}
