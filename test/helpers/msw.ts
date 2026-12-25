// アダプターのテストで使う、MSW の起動と後始末、取得元の作り方。
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll } from "vitest";
import { SourceFailure } from "../../src/core/errors";
import type { ResolvedSource } from "../../src/config/settings";
import type { Service } from "../../src/core/types";

export function useMsw() {
  const server = setupServer();
  beforeAll(() => {
    server.listen({ onUnhandledFrame: "error" });
  });
  afterEach(() => {
    server.resetHandlers();
  });
  afterAll(() => {
    server.close();
  });
  return server;
}

export function makeSource(
  service: Service,
  url: string,
  over: Partial<ResolvedSource> = {},
): ResolvedSource {
  const parsed = new URL(url);
  const sourceId = `${service}:${parsed.host}${parsed.pathname}`;
  return {
    sourceId,
    key: sourceId,
    service,
    host: parsed.host,
    url,
    label: parsed.pathname.split("/").at(-1) ?? "",
    ...over,
  };
}

export async function failureOf(promise: Promise<unknown>): Promise<SourceFailure> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof SourceFailure) return error;
    throw error;
  }
  throw new Error("失敗するはずが、成功した");
}
