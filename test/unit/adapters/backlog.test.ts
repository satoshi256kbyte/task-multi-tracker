import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { fetchBacklog } from "../../../src/adapters/backlog";
import { failureOf, makeSource, useMsw } from "../../helpers/msw";

const server = useMsw();
const source = makeSource("backlog", "https://example.backlog.com/projects/PROJ_A");
const KEY = "backlog-test-key";

function issue(n: number, over: Record<string, unknown> = {}) {
  return {
    issueKey: `PROJ_A-${String(n)}`,
    summary: `課題 ${String(n)}`,
    status: { id: 1, name: "未対応" },
    assignee: { name: "山田" },
    startDate: "2026-12-01T00:00:00Z",
    dueDate: "2026-12-20T00:00:00Z",
    updated: "2026-12-10T05:00:00Z",
    ...over,
  };
}

function useApi(pages: (offset: number) => unknown[] | Record<string, unknown>) {
  const issueCalls: URL[] = [];
  const projectCalls: URL[] = [];
  server.use(
    http.get("https://example.backlog.com/api/v2/projects/PROJ_A", ({ request }) => {
      projectCalls.push(new URL(request.url));
      return HttpResponse.json({ id: 7 });
    }),
    http.get("https://example.backlog.com/api/v2/issues", ({ request }) => {
      const url = new URL(request.url);
      issueCalls.push(url);
      return HttpResponse.json(pages(Number(url.searchParams.get("offset"))));
    }),
  );
  return { issueCalls, projectCalls };
}

describe("Backlog の呼び方(docs/外部API.md)", () => {
  it("プロジェクトの ID を取ってから、課題を新しい順に100件ずつ取る", async () => {
    const { issueCalls, projectCalls } = useApi(() => [issue(1)]);
    const result = await fetchBacklog(source, KEY, { since: null });
    expect(projectCalls[0]?.searchParams.get("apiKey")).toBe(KEY);
    const q = issueCalls[0]?.searchParams;
    expect(q?.get("projectId[]")).toBe("7");
    expect(q?.get("count")).toBe("100");
    expect(q?.get("offset")).toBe("0");
    expect(q?.get("sort")).toBe("updated");
    expect(q?.get("order")).toBe("desc");
    expect(q?.get("apiKey")).toBe(KEY);
    expect(q?.has("updatedSince")).toBe(false);
    expect(result.complete).toBe(true);
    expect(result.next).toBeNull();
  });

  it("課題を共通のタスクに変える", async () => {
    useApi(() => [issue(1), issue(2, { status: { id: 4, name: "完了" }, assignee: null })]);
    const { tasks } = await fetchBacklog(source, KEY, { since: null });
    expect(tasks[0]).toEqual({
      closedAt: null,
      id: "backlog:example.backlog.com/PROJ_A-1",
      kind: "issue",
      service: "backlog",
      title: "課題 1",
      status: "未対応",
      closed: false,
      assignee: "山田",
      start: "2026-12-01",
      due: "2026-12-20",
      url: "https://example.backlog.com/view/PROJ_A-1",
      updatedAt: "2026-12-10T05:00:00Z",
      refs: [],
      commentRefs: [],
      review: null,
    });
    expect(tasks[1]).toMatchObject({ closed: true, status: "完了", assignee: null });
  });

  it("前回の時刻があれば、その日付を updatedSince に付ける", async () => {
    const { issueCalls } = useApi(() => []);
    await fetchBacklog(source, KEY, { since: "2026-12-05T23:30:00.000Z" });
    expect(issueCalls[0]?.searchParams.get("updatedSince")).toBe("2026-12-05");
  });

  it("100件ちょうどなら次のページへ進み、100件より少なければ終わる", async () => {
    const { issueCalls } = useApi((offset) =>
      offset === 0 ? Array.from({ length: 100 }, (_, i) => issue(i)) : [issue(500)],
    );
    const result = await fetchBacklog(source, KEY, { since: null });
    expect(issueCalls.map((u) => u.searchParams.get("offset"))).toEqual(["0", "100"]);
    expect(result.tasks).toHaveLength(101);
    expect(result.complete).toBe(true);
  });

  it("20ページで止め、取りきれていないと返す", async () => {
    const { issueCalls } = useApi((offset) =>
      Array.from({ length: 100 }, (_, i) => issue(offset + i)),
    );
    const result = await fetchBacklog(source, KEY, { since: null });
    expect(issueCalls).toHaveLength(20);
    expect(result.tasks).toHaveLength(2000);
    expect(result.complete).toBe(false);
    expect(result.next).toBe("21");
  });

  it("形の違う課題は捨てる", async () => {
    useApi(() => [issue(1), { issueKey: "X-1" }, "x", issue(3)]);
    const { tasks } = await fetchBacklog(source, KEY, { since: null });
    expect(tasks.map((t) => t.title)).toEqual(["課題 1", "課題 3"]);
  });

  it("課題の返事が配列でなければ invalidResponse", async () => {
    useApi(() => ({ a: 1 }));
    expect((await failureOf(fetchBacklog(source, KEY, { since: null }))).error.kind).toBe(
      "invalidResponse",
    );
  });

  it("プロジェクトの返事に id がなければ invalidResponse", async () => {
    server.use(
      http.get("https://example.backlog.com/api/v2/projects/PROJ_A", () => HttpResponse.json({})),
    );
    expect((await failureOf(fetchBacklog(source, KEY, { since: null }))).error.kind).toBe(
      "invalidResponse",
    );
  });
});

describe("Backlog の失敗の種類", () => {
  it.each([
    [401, "auth"],
    [403, "auth"],
    [404, "notFound"],
    [429, "rateLimit"],
    [500, "http"],
  ] as const)("プロジェクトの取得が %i なら %s", async (status, kind) => {
    server.use(
      http.get("https://example.backlog.com/api/v2/projects/PROJ_A", () =>
        HttpResponse.json({}, { status }),
      ),
    );
    const failure = await failureOf(fetchBacklog(source, KEY, { since: null }));
    expect(failure.error).toEqual({ kind, sourceLabel: "PROJ_A", status });
    expect(JSON.stringify(failure.error)).not.toContain(KEY);
  });

  it("課題の取得が 429 なら rateLimit", async () => {
    server.use(
      http.get("https://example.backlog.com/api/v2/projects/PROJ_A", () =>
        HttpResponse.json({ id: 7 }),
      ),
      http.get("https://example.backlog.com/api/v2/issues", () =>
        HttpResponse.json({}, { status: 429 }),
      ),
    );
    expect((await failureOf(fetchBacklog(source, KEY, { since: null }))).error.kind).toBe(
      "rateLimit",
    );
  });
});

describe("Backlog の全部取り直し(docs/外部API.md「全部取り直すときの並び」)", () => {
  it("作った順の古い順で、更新の時刻は付けない", async () => {
    const { issueCalls } = useApi(() => [issue(1)]);
    await fetchBacklog(source, KEY, { since: "2026-12-05T00:00:00Z", refetch: { resume: null } });
    const q = issueCalls[0]?.searchParams;
    expect(q?.get("sort")).toBe("created");
    expect(q?.get("order")).toBe("asc");
    expect(q?.has("updatedSince")).toBe(false);
    expect(q?.get("offset")).toBe("0");
  });

  it("20ページで止まったら、最後に取ったページの番号を続きの位置にし、そこから続けられる", async () => {
    const first = useApi((offset) => Array.from({ length: 100 }, (_, i) => issue(offset + i)));
    const result = await fetchBacklog(source, KEY, { since: null, refetch: { resume: null } });
    expect(first.issueCalls).toHaveLength(20);
    expect(result.complete).toBe(false);
    // 続きはページの番号で覚える(docs/データ構造.md)。20ページ目は offset 1900
    expect(result.next).toBe("20");

    server.resetHandlers();
    const second = useApi((offset) => (offset >= 2000 ? [issue(offset)] : [issue(1), issue(2)]));
    await fetchBacklog(source, KEY, { since: null, refetch: { resume: "20" } });
    expect(second.issueCalls[0]?.searchParams.get("offset")).toBe("1900");
  });

  it("3回以上に分けても、続きの位置は20を超えて進む", async () => {
    useApi((offset) => Array.from({ length: 100 }, (_, i) => issue(offset + i)));
    const second = await fetchBacklog(source, KEY, { since: null, refetch: { resume: "20" } });
    // 2回目は20ページ目から39ページ目までを取り、39ページ目を続きにする
    expect(second.complete).toBe(false);
    expect(second.next).toBe("39");
  });
});

describe("Backlog の参照(FR-001)", () => {
  it("題名と説明にある参照を refs に持たせ、自分自身は除く。commentRefs は空", async () => {
    useApi(() => [
      issue(1, {
        summary: "PROJ_A-1 と PROJ_B-2",
        description:
          "見る: https://example.backlog.com/view/PROJ_A-3 と https://github.com/o/r/pull/9",
      }),
    ]);
    const { tasks } = await fetchBacklog(source, KEY, { since: null });
    expect(tasks[0]?.refs).toEqual([
      "backlog:example.backlog.com/PROJ_A-3",
      "github:github.com/o/r#9",
      "backlog-key:PROJ_B-2",
    ]);
    expect(tasks[0]?.commentRefs).toEqual([]);
  });
});

describe("Backlog の呼び出しの上限(FR-002、FR-005、FR-010)", () => {
  const PROJECT = "https://example.backlog.com/api/v2/projects/PROJ_A";

  it("429 は rateLimit で、x-ratelimit-reset の時刻から待つ分を付ける", async () => {
    const reset = String(Math.floor(Date.now() / 1000) + 290);
    server.use(
      http.get(PROJECT, () =>
        HttpResponse.json({}, { status: 429, headers: { "x-ratelimit-reset": reset } }),
      ),
    );
    const failure = await failureOf(fetchBacklog(source, KEY, { since: null }));
    expect(failure.error).toMatchObject({ kind: "rateLimit", status: 429, waitMinutes: 5 });
  });

  it("403 で x-ratelimit-remaining が 0 なら rateLimit。戻る時刻がなければ待つ分は付けない", async () => {
    server.use(
      http.get(PROJECT, () =>
        HttpResponse.json({}, { status: 403, headers: { "x-ratelimit-remaining": "0" } }),
      ),
    );
    const failure = await failureOf(fetchBacklog(source, KEY, { since: null }));
    expect(failure.error.kind).toBe("rateLimit");
    expect(failure.error.waitMinutes).toBeUndefined();
  });

  it("残りがある 403 は auth のまま", async () => {
    server.use(
      http.get(PROJECT, () =>
        HttpResponse.json({}, { status: 403, headers: { "x-ratelimit-remaining": "10" } }),
      ),
    );
    const failure = await failureOf(fetchBacklog(source, KEY, { since: null }));
    expect(failure.error.kind).toBe("auth");
  });
});

describe("Backlog の完了日(FR-006)", () => {
  it("応答に項目がないので、完了した課題の closedAt もいつも null。追加の呼び出しはしない", async () => {
    const { issueCalls, projectCalls } = useApi(() => [
      issue(1, { status: { id: 4, name: "完了" }, closedDate: "2026-12-10T00:00:00Z" }),
      issue(2),
    ]);
    const { tasks } = await fetchBacklog(source, KEY, { since: null });
    expect(tasks.map((t) => t.closed)).toEqual([true, false]);
    expect(tasks.map((t) => t.closedAt)).toEqual([null, null]);
    expect(projectCalls).toHaveLength(1);
    expect(issueCalls).toHaveLength(1);
  });
});
