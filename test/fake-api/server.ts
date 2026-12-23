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
