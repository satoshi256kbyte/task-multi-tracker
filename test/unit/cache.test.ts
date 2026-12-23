import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { emptyCache, loadCache, saveCache, type CacheIo } from "../../src/storage/cache";
import type { CacheFile, SourceCache, Task } from "../../src/core/types";

const task: Task = {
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
    await writeFile(file, JSON.stringify({ version: 2, sources: { a: entry() } }));
    expect(await loadCache(file)).toEqual(emptyCache());
  });

  it("形が違うときは、空から始める", async () => {
    await mkdir(path.dirname(file), { recursive: true });
    for (const body of ["null", "[]", '"x"', '{"version":1}', '{"version":1,"sources":[]}']) {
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
        version: 1,
        sources: {
          good: entry([task, bad, broken as unknown as Task]),
          wrong: { fetchedAt: 1 },
          noRefetch: { ...entry(), refetch: { startedAt: "t", next: "2", seenIds: [1] } },
        },
      }),
    );
    const loaded = await loadCache(file);
    expect(Object.keys(loaded.sources)).toEqual(["good"]);
    expect(loaded.sources["good"]?.tasks).toEqual([task]);
  });

  it("全部取り直しの続きを読める", async () => {
    const refetch = { startedAt: "2026-12-02T00:00:00Z", next: "3", seenIds: [task.id] };
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(
      file,
      JSON.stringify({ version: 1, sources: { s: { ...entry(), complete: false, refetch } } }),
    );
    expect((await loadCache(file)).sources["s"]?.refetch).toEqual(refetch);
  });

  it("__proto__ という名前の取得元があっても、プロトタイプを書き換えない", async () => {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, `{"version":1,"sources":{"__proto__":${JSON.stringify(entry())}}}`);
    const loaded = await loadCache(file);
    expect(Object.getPrototypeOf(loaded.sources)).toBe(Object.prototype);
    expect(Object.keys(loaded.sources)).toEqual(["__proto__"]);
  });
});

describe("saveCache(Q3、Q5、SC-006)", () => {
  it("保存したものを、読み直せる", async () => {
    const cache: CacheFile = { version: 1, sources: { "github:github.com/o/r": entry() } };
    await saveCache(file, cache, new Set(["github:github.com/o/r"]));
    expect(await loadCache(file)).toEqual(cache);
  });

  it("どの案件も使わない取得元の項目を、保存で消す", async () => {
    const cache: CacheFile = { version: 1, sources: { used: entry(), unused: entry() } };
    await saveCache(file, cache, new Set(["used"]));
    expect(Object.keys((await loadCache(file)).sources)).toEqual(["used"]);
  });

  it("一時ファイルに書いてから名前を変える。残った一時ファイルはない", async () => {
    await saveCache(file, { version: 1, sources: { a: entry() } }, new Set(["a"]));
    expect(await readdir(path.dirname(file))).toEqual(["cache.json"]);
  });

  it("名前の変更に失敗しても、前の控えは壊れず、一時ファイルを残さない", async () => {
    await saveCache(file, { version: 1, sources: { a: entry() } }, new Set(["a"]));
    const before = await readFile(file, "utf8");
    const failing: CacheIo = {
      mkdir,
      writeFile,
      readFile,
      rm,
      rename: () => Promise.reject(new Error("disk error")),
    };
    await expect(
      saveCache(file, { version: 1, sources: { b: entry([]) } }, new Set(["b"]), failing),
    ).rejects.toThrow("disk error");
    expect(await readFile(file, "utf8")).toBe(before);
    expect(await readdir(path.dirname(file))).toEqual(["cache.json"]);
  });

  it("トークン、URL のクエリ、エラーの詳細を持たない。知らない項目は保存しない", async () => {
    const dirty = {
      version: 1,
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
