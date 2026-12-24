import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { emptyCache, loadCache, saveCache, type CacheIo } from "../../src/storage/cache";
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
  updatedAt: "2026-12-01T00:00:00Z",
};

const entry = (tasks: Task[] = [task]): SourceCache => ({
  fetchedAt: "2026-12-01T00:00:00Z",
  complete: true,
  tasks,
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

  it("形が違うときは、空から始める", async () => {
    await mkdir(path.dirname(file), { recursive: true });
    for (const body of ["null", "[]", '"x"', '{"version":2}', '{"version":2,"sources":[]}']) {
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
        version: 2,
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
      JSON.stringify({ version: 2, sources: { s: { ...entry(), complete: false, refetch } } }),
    );
    expect((await loadCache(file)).sources["s"]?.refetch).toEqual(refetch);
  });

  it("kind が3つの値以外の控えは、使わず空から始める", async () => {
    await mkdir(path.dirname(file), { recursive: true });
    const sources = { s: entry([{ ...task, kind: "bug" as unknown as Task["kind"] }]) };
    await writeFile(file, JSON.stringify({ version: 2, sources }));
    expect(await loadCache(file)).toEqual(emptyCache());
  });

  it("3つの kind を読める", async () => {
    await mkdir(path.dirname(file), { recursive: true });
    const tasks = (["issue", "pull_request", "merge_request"] as const).map((kind, i) => ({
      ...task,
      id: `t${String(i)}`,
      kind,
    }));
    await writeFile(file, JSON.stringify({ version: 2, sources: { s: entry(tasks) } }));
    expect((await loadCache(file)).sources["s"]?.tasks).toEqual(tasks);
  });

  it.each([
    ["stream が2つの語以外", { stream: "pulls", next: "2" }],
    ["stream がない", { next: "2" }],
    ["REST のページ番号が 0", { stream: "issues", next: "0" }],
    ["REST のページ番号が 21", { stream: "merge_requests", next: "21" }],
    ["REST のページ番号が整数でない", { stream: "issues", next: "1.5" }],
    ["REST のページ番号が負", { stream: "issues", next: "-1" }],
  ])("続きが外れた控え(%s)は、使わず空から始める", async (_name, bad) => {
    await mkdir(path.dirname(file), { recursive: true });
    const refetch = { startedAt: "t", seenIds: [], ...bad };
    await writeFile(
      file,
      JSON.stringify({ version: 2, sources: { s: { ...entry(), complete: false, refetch } } }),
    );
    expect(await loadCache(file)).toEqual(emptyCache());
  });

  it.each(["1", "20"])("続きのページ番号 %s は読める", async (next) => {
    await mkdir(path.dirname(file), { recursive: true });
    const refetch = { startedAt: "t", stream: "merge_requests", next, seenIds: [] };
    await writeFile(
      file,
      JSON.stringify({ version: 2, sources: { s: { ...entry(), complete: false, refetch } } }),
    );
    expect((await loadCache(file)).sources["s"]?.refetch).toEqual(refetch);
  });

  it("GitHub Projects の続きは endCursor(空でない文字列)、Backlog は offset を読める", async () => {
    await mkdir(path.dirname(file), { recursive: true });
    const projects = "github:github.com/orgs/o/projects/3";
    const cursor = { startedAt: "t", stream: "issues", next: "Y3Vyc29y", seenIds: [] };
    const offset = { startedAt: "t", stream: "issues", next: "1900", seenIds: [] };
    const sources = {
      [projects]: { ...entry(), complete: false, refetch: cursor },
      "backlog:h.example/PROJ": { ...entry(), complete: false, refetch: offset },
    };
    await writeFile(file, JSON.stringify({ version: 2, sources }));
    const loaded = await loadCache(file);
    expect(loaded.sources[projects]?.refetch).toEqual(cursor);
    expect(loaded.sources["backlog:h.example/PROJ"]?.refetch).toEqual(offset);
  });

  it("保存した控えにトークンと URL のクエリを持ち込まない", async () => {
    const dirty = { ...task, token: "secret-token", url: "https://example.com/x" };
    await saveCache(file, { version: 2, sources: { a: entry([dirty]) } }, new Set(["a"]));
    const text = await readFile(file, "utf8");
    expect(text).not.toContain("secret-token");
    expect(text).not.toContain("?");
  });

  it("__proto__ という名前の取得元があっても、プロトタイプを書き換えない", async () => {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, `{"version":2,"sources":{"__proto__":${JSON.stringify(entry())}}}`);
    const loaded = await loadCache(file);
    expect(Object.getPrototypeOf(loaded.sources)).toBe(Object.prototype);
    expect(Object.keys(loaded.sources)).toEqual(["__proto__"]);
  });
});

describe("saveCache(Q3、Q5、SC-006)", () => {
  it("保存したものを、読み直せる", async () => {
    const cache: CacheFile = { version: 2, sources: { "github:github.com/o/r": entry() } };
    await saveCache(file, cache, new Set(["github:github.com/o/r"]));
    expect(await loadCache(file)).toEqual(cache);
  });

  it("どの案件も使わない取得元の項目を、保存で消す", async () => {
    const cache: CacheFile = { version: 2, sources: { used: entry(), unused: entry() } };
    await saveCache(file, cache, new Set(["used"]));
    expect(Object.keys((await loadCache(file)).sources)).toEqual(["used"]);
  });

  it("一時ファイルに書いてから名前を変える。残った一時ファイルはない", async () => {
    await saveCache(file, { version: 2, sources: { a: entry() } }, new Set(["a"]));
    expect(await readdir(path.dirname(file))).toEqual(["cache.json"]);
  });

  it("名前の変更に失敗しても、前の控えは壊れず、一時ファイルを残さない", async () => {
    await saveCache(file, { version: 2, sources: { a: entry() } }, new Set(["a"]));
    const before = await readFile(file, "utf8");
    const failing: CacheIo = {
      mkdir,
      writeFile,
      readFile,
      rm,
      rename: () => Promise.reject(new Error("disk error")),
    };
    await expect(
      saveCache(file, { version: 2, sources: { b: entry([]) } }, new Set(["b"]), failing),
    ).rejects.toThrow("disk error");
    expect(await readFile(file, "utf8")).toBe(before);
    expect(await readdir(path.dirname(file))).toEqual(["cache.json"]);
  });

  it("トークン、URL のクエリ、エラーの詳細を持たない。知らない項目は保存しない", async () => {
    const dirty = {
      version: 2,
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
