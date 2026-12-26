import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  emptyCache,
  loadCache,
  loadCacheWithNotice,
  saveCache,
  type CacheIo,
} from "../../src/storage/cache";
import { CACHE_SHAPE_CHANGED } from "../../src/core/messages";
import type { CacheFile, SourceCache, Task } from "../../src/core/types";

const task: Task = {
  kind: "issue",
  id: "github:github.com/o/r#1",
  service: "github",
  title: "題名",
  status: "open",
  closed: false,
  assignee: null,
  start: null,
  due: "2026-12-31",
  url: "https://github.com/o/r/issues/1",
  closedAt: null,
  updatedAt: "2026-12-01T00:00:00Z",
  refs: [],
  commentRefs: [],
  review: null,
};

const entry = (tasks: Task[] = [task]): SourceCache => ({
  fetchedAt: "2026-12-01T00:00:00Z",
  complete: true,
  tasks,
  commentsSince: null,
  refetch: null,
});

let dir: string;
let file: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "tmt-cache-"));
  file = path.join(dir, "storage", "cache.json");
});

afterEach(async () => {
  await rm(dir, { recursive: true });
});

describe("loadCacheWithNotice(FR-015)", () => {
  it("版が違う控えを捨てたときだけ、通知の文を返す", async () => {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify({ version: 3, sources: { a: entry() } }));
    const result = await loadCacheWithNotice(file);
    expect(result.cache).toEqual(emptyCache());
    expect(result.notice).toBe(CACHE_SHAPE_CHANGED);
  });

  it("ファイルがない、壊れている、版が同じときは通知しない", async () => {
    expect((await loadCacheWithNotice(file)).notice).toBeNull();
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, "{ broken");
    expect((await loadCacheWithNotice(file)).notice).toBeNull();
    await writeFile(file, JSON.stringify({ version: 5, sources: { a: entry() } }));
    const ok = await loadCacheWithNotice(file);
    expect(ok.notice).toBeNull();
    expect(Object.keys(ok.cache.sources)).toEqual(["a"]);
  });
});

describe("loadCache(FR-021)", () => {
  it("ファイルがなければ、空から始める", async () => {
    expect(await loadCache(file)).toEqual(emptyCache());
  });

  it("壊れている JSON は、空から始める", async () => {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, "{ broken");
    expect(await loadCache(file)).toEqual(emptyCache());
  });

  it("version が違うときは、空から始める", async () => {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify({ version: 1, sources: { a: entry() } }));
    expect(await loadCache(file)).toEqual(emptyCache());
  });

  it.each([1, 2, 3, 4])(
    "版が %i の控え(版 4 以前を含む)は使わず、空から始める(FR-009)",
    async (version) => {
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, JSON.stringify({ version, sources: { a: entry() } }));
      expect(await loadCache(file)).toEqual(emptyCache());
    },
  );

  it("版 5 の控えを、参照とコメントの続きの位置ごと書き出して読み戻せる", async () => {
    const filled = {
      ...task,
      refs: ["github:github.com/o/r#2", "backlog-key:PROJ-1"],
      commentRefs: ["gitlab:gitlab.com/g/p!3", "backlog:h.example/PROJ-2"],
    };
    const cache: CacheFile = {
      version: 5,
      sources: { a: { ...entry([filled]), commentsSince: "2026-12-01T00:00:00Z" } },
    };
    await saveCache(file, cache, new Set(["a"]));
    expect(await loadCache(file)).toEqual(cache);
  });

  it.each([
    ["refs の要素が参照の形でない", { refs: ["https://example.com/x"] }],
    ["commentRefs の要素が参照の形でない", { commentRefs: ["PROJ-1"] }],
    ["refs の要素が文字列でない", { refs: [1] }],
    ["refs が配列でない", { refs: "github:github.com/o/r#2" }],
    ["commentRefs がない", { commentRefs: undefined }],
    [
      "refs が51件",
      { refs: Array.from({ length: 51 }, (_, i) => `github:github.com/o/r#${String(i)}`) },
    ],
  ])("%s控えは、使わず空から始める(FR-009)", async (_name, over) => {
    await mkdir(path.dirname(file), { recursive: true });
    const sources = { s: entry([{ ...task, ...over } as unknown as Task]) };
    await writeFile(file, JSON.stringify({ version: 5, sources }));
    expect(await loadCache(file)).toEqual(emptyCache());
  });

  it.each([
    ["数", 1],
    ["配列", []],
    ["未設定", undefined],
  ])("commentsSince が%sの控えは、使わず空から始める(FR-009)", async (_name, commentsSince) => {
    await mkdir(path.dirname(file), { recursive: true });
    const sources = { s: { ...entry(), commentsSince } };
    await writeFile(file, JSON.stringify({ version: 5, sources }));
    expect(await loadCache(file)).toEqual(emptyCache());
  });

  it("review が null か欠けていれば null、外れた値も null にして、控え全体は捨てない", async () => {
    await mkdir(path.dirname(file), { recursive: true });
    const withoutReview: Partial<Task> = { ...task };
    delete withoutReview.review;
    const bad = { approval: "maybe", ci: null, conflict: null };
    const sources = {
      s: entry([
        { ...task, id: "a" },
        { ...withoutReview, id: "b" } as unknown as Task,
        { ...task, id: "c", review: bad } as unknown as Task,
      ]),
    };
    await writeFile(file, JSON.stringify({ version: 5, sources }));
    const tasks = (await loadCache(file)).sources["s"]?.tasks ?? [];
    expect(tasks.map((t) => [t.id, t.review])).toEqual([
      ["a", null],
      ["b", null],
      ["c", null],
    ]);
  });

  it("形が違うときは、空から始める", async () => {
    await mkdir(path.dirname(file), { recursive: true });
    for (const body of ["null", "[]", '"x"', '{"version":5}', '{"version":5,"sources":[]}']) {
      await writeFile(file, body);
      expect(await loadCache(file)).toEqual(emptyCache());
    }
  });

  it("形が違う取得元の項目と課題だけを捨て、他は残す", async () => {
    await mkdir(path.dirname(file), { recursive: true });
    const bad = { ...task, url: "http://example.com/x" };
    const broken = { ...task, id: 5 };
    await writeFile(
      file,
      JSON.stringify({
        version: 5,
        sources: {
          good: entry([task, bad, broken as unknown as Task]),
          wrong: { fetchedAt: 1 },
          noRefetch: {
            ...entry(),
            refetch: { startedAt: "t", stream: "issues", next: "2", seenIds: [1] },
          },
        },
      }),
    );
    const loaded = await loadCache(file);
    expect(Object.keys(loaded.sources)).toEqual(["good"]);
    expect(loaded.sources["good"]?.tasks).toEqual([task]);
  });

  it("全部取り直しの続きを読める", async () => {
    const refetch = {
      startedAt: "2026-12-02T00:00:00Z",
      stream: "issues",
      next: "3",
      seenIds: [task.id],
    };
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(
      file,
      JSON.stringify({ version: 5, sources: { s: { ...entry(), complete: false, refetch } } }),
    );
    expect((await loadCache(file)).sources["s"]?.refetch).toEqual(refetch);
  });

  it("kind が3つの値以外の控えは、使わず空から始める", async () => {
    await mkdir(path.dirname(file), { recursive: true });
    const sources = { s: entry([{ ...task, kind: "bug" as unknown as Task["kind"] }]) };
    await writeFile(file, JSON.stringify({ version: 5, sources }));
    expect(await loadCache(file)).toEqual(emptyCache());
  });

  it("3つの kind を読める", async () => {
    await mkdir(path.dirname(file), { recursive: true });
    const tasks = (["issue", "pull_request", "merge_request"] as const).map((kind, i) => ({
      ...task,
      id: `t${String(i)}`,
      kind,
    }));
    await writeFile(file, JSON.stringify({ version: 5, sources: { s: entry(tasks) } }));
    expect((await loadCache(file)).sources["s"]?.tasks).toEqual(tasks);
  });

  it.each([
    ["stream が2つの語以外", { stream: "pulls", next: "2" }],
    ["stream がない", { next: "2" }],
    ["REST のページ番号が 0", { stream: "issues", next: "0" }],
    ["REST のページ番号が整数でない", { stream: "issues", next: "1.5" }],
    ["REST のページ番号が負", { stream: "issues", next: "-1" }],
  ])("続きが外れた控え(%s)は、使わず空から始める", async (_name, bad) => {
    await mkdir(path.dirname(file), { recursive: true });
    const refetch = { startedAt: "t", seenIds: [], ...bad };
    await writeFile(
      file,
      JSON.stringify({ version: 5, sources: { s: { ...entry(), complete: false, refetch } } }),
    );
    expect(await loadCache(file)).toEqual(emptyCache());
  });

  // 1回に取るのは20ページまでだが、続きの位置は回を重ねると20を超える(docs/データ構造.md)
  it.each(["1", "20", "21", "39"])("続きのページ番号 %s は読める", async (next) => {
    await mkdir(path.dirname(file), { recursive: true });
    const refetch = { startedAt: "t", stream: "merge_requests", next, seenIds: [] };
    await writeFile(
      file,
      JSON.stringify({ version: 5, sources: { s: { ...entry(), complete: false, refetch } } }),
    );
    expect((await loadCache(file)).sources["s"]?.refetch).toEqual(refetch);
  });

  it("GitHub Projects の続きは endCursor(空でない文字列)、Backlog はページの番号を読める", async () => {
    await mkdir(path.dirname(file), { recursive: true });
    const projects = "github:github.com/orgs/o/projects/3";
    const cursor = { startedAt: "t", stream: "issues", next: "Y3Vyc29y", seenIds: [] };
    const offset = { startedAt: "t", stream: "issues", next: "20", seenIds: [] };
    const sources = {
      [projects]: { ...entry(), complete: false, refetch: cursor },
      "backlog:h.example/PROJ": { ...entry(), complete: false, refetch: offset },
    };
    await writeFile(file, JSON.stringify({ version: 5, sources }));
    const loaded = await loadCache(file);
    expect(loaded.sources[projects]?.refetch).toEqual(cursor);
    expect(loaded.sources["backlog:h.example/PROJ"]?.refetch).toEqual(offset);
  });

  it("控えのキーに `<KEY>@` の接頭辞が付いた GitHub Projects の続きも、今の形も読める(版は 4 のまま)", async () => {
    await mkdir(path.dirname(file), { recursive: true });
    const withKey = "ACME@github:github.com/orgs/o/projects/3";
    const plain = "github:github.com/orgs/o/projects/3";
    const cursor = { startedAt: "t", stream: "issues", next: "Y3Vyc29y", seenIds: [] };
    const sources = {
      [withKey]: { ...entry(), complete: false, refetch: cursor },
      [plain]: { ...entry(), complete: false, refetch: cursor },
    };
    await writeFile(file, JSON.stringify({ version: 5, sources }));
    const loaded = await loadCache(file);
    expect(loaded.sources[withKey]?.refetch).toEqual(cursor);
    expect(loaded.sources[plain]?.refetch).toEqual(cursor);
  });

  it("接頭辞付きでも、Projects の続きが空の文字列なら読まない", async () => {
    await mkdir(path.dirname(file), { recursive: true });
    const withKey = "ACME@github:github.com/orgs/o/projects/3";
    const bad = { startedAt: "t", stream: "issues", next: "", seenIds: [] };
    const sources = { [withKey]: { ...entry(), complete: false, refetch: bad } };
    await writeFile(file, JSON.stringify({ version: 5, sources }));
    expect(await loadCache(file)).toEqual(emptyCache());
  });

  it("どの案件も使っていない `<KEY>@` 付きの項目は、次の保存で消える", async () => {
    await saveCache(
      file,
      {
        version: 5,
        sources: { "ACME@github:github.com/o/r": entry(), "github:github.com/o/r": entry() },
      },
      new Set(["github:github.com/o/r"]),
    );
    const loaded = await loadCache(file);
    expect(Object.keys(loaded.sources)).toEqual(["github:github.com/o/r"]);
  });

  it("保存した控えにトークンと URL のクエリを持ち込まない", async () => {
    const dirty = { ...task, token: "secret-token", url: "https://example.com/x" };
    await saveCache(file, { version: 5, sources: { a: entry([dirty]) } }, new Set(["a"]));
    const text = await readFile(file, "utf8");
    expect(text).not.toContain("secret-token");
    expect(text).not.toContain("?");
  });

  it("__proto__ という名前の取得元があっても、プロトタイプを書き換えない", async () => {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, `{"version":5,"sources":{"__proto__":${JSON.stringify(entry())}}}`);
    const loaded = await loadCache(file);
    expect(Object.getPrototypeOf(loaded.sources)).toBe(Object.prototype);
    expect(Object.keys(loaded.sources)).toEqual(["__proto__"]);
  });
});

describe("saveCache(Q3、Q5、SC-006)", () => {
  it("保存したものを、読み直せる", async () => {
    const cache: CacheFile = { version: 5, sources: { "github:github.com/o/r": entry() } };
    await saveCache(file, cache, new Set(["github:github.com/o/r"]));
    expect(await loadCache(file)).toEqual(cache);
  });

  it("どの案件も使わない取得元の項目を、保存で消す", async () => {
    const cache: CacheFile = { version: 5, sources: { used: entry(), unused: entry() } };
    await saveCache(file, cache, new Set(["used"]));
    expect(Object.keys((await loadCache(file)).sources)).toEqual(["used"]);
  });

  it("一時ファイルに書いてから名前を変える。残った一時ファイルはない", async () => {
    await saveCache(file, { version: 5, sources: { a: entry() } }, new Set(["a"]));
    expect(await readdir(path.dirname(file))).toEqual(["cache.json"]);
  });

  it("名前の変更に失敗しても、前の控えは壊れず、一時ファイルを残さない", async () => {
    await saveCache(file, { version: 5, sources: { a: entry() } }, new Set(["a"]));
    const before = await readFile(file, "utf8");
    const failing: CacheIo = {
      mkdir,
      writeFile,
      readFile,
      rm,
      rename: () => Promise.reject(new Error("disk error")),
    };
    await expect(
      saveCache(file, { version: 5, sources: { b: entry([]) } }, new Set(["b"]), failing),
    ).rejects.toThrow("disk error");
    expect(await readFile(file, "utf8")).toBe(before);
    expect(await readdir(path.dirname(file))).toEqual(["cache.json"]);
  });

  it("トークン、URL のクエリ、エラーの詳細を持たない。知らない項目は保存しない", async () => {
    const dirty = {
      version: 5,
      token: "SECRET-TOKEN",
      sources: {
        a: {
          ...entry([{ ...task, apiKey: "SECRET-KEY" } as Task]),
          lastError: "fetch failed: https://x.example/api?apiKey=SECRET-KEY",
          refetch: null,
        },
      },
    } as unknown as CacheFile;
    await saveCache(file, dirty, new Set(["a"]));
    const text = await readFile(file, "utf8");
    expect(text).not.toContain("SECRET");
    expect(text).not.toContain("lastError");
  });
});

describe("loadCache の closedAt(版 5。FR-006、SC-006)", () => {
  const closedIssue: Task = { ...task, closed: true, status: "closed", closedAt: "2026-12-10" };

  const loadOne = async (raw: Record<string, unknown>): Promise<Task | undefined> => {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify({ version: 5, sources: { a: entry([raw as never]) } }));
    return (await loadCache(file)).sources["a"]?.tasks[0];
  };

  it("有効な日付の closedAt は、そのまま読み戻せる", async () => {
    const loaded = await loadOne({ ...closedIssue });
    expect(loaded?.closedAt).toBe("2026-12-10");
  });

  it.each([
    ["欠け", undefined],
    ["数", 20261210],
    ["存在しない日付", "2026-02-30"],
    ["時刻付き", "2026-12-10T00:00:00Z"],
    ["空文字", ""],
    ["日付でない文字", "あした"],
  ])("closedAt が %s のときは null にして、控え全体は捨てない", async (_name, value) => {
    const raw: Record<string, unknown> = { ...closedIssue };
    if (value === undefined) delete raw["closedAt"];
    else raw["closedAt"] = value;
    const loaded = await loadOne(raw);
    expect(loaded?.id).toBe(task.id);
    expect(loaded?.closedAt).toBeNull();
  });

  it("課題でないタスクと、closed が false のタスクの closedAt は null に直す", async () => {
    expect((await loadOne({ ...closedIssue, kind: "pull_request" }))?.closedAt).toBeNull();
    expect((await loadOne({ ...closedIssue, kind: "merge_request" }))?.closedAt).toBeNull();
    expect((await loadOne({ ...closedIssue, closed: false }))?.closedAt).toBeNull();
  });

  it("書き出して読み戻すと、closedAt が変わらない", async () => {
    await saveCache(file, { version: 5, sources: { a: entry([closedIssue]) } }, new Set(["a"]));
    expect((await loadCache(file)).sources["a"]?.tasks[0]?.closedAt).toBe("2026-12-10");
  });

  it("版 4 の控えは使わず、空から始め、通知の文は CACHE_SHAPE_CHANGED", async () => {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify({ version: 4, sources: { a: entry() } }));
    const result = await loadCacheWithNotice(file);
    expect(result.cache).toEqual(emptyCache());
    expect(result.notice).toBe(CACHE_SHAPE_CHANGED);
  });
});
