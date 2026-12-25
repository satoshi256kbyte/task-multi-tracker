import { execFileSync } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  open,
  readdir,
  rmdir,
  symlink,
  unlink,
  utimes,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fetchBacklogCsv } from "../../src/adapters/backlog-csv";
import type { ResolvedSource } from "../../src/config/settings";

// 作り物の値だけの CSV(FR-018)
const CSV = [
  "キー,件名,詳細,状態ID,状態,担当者,開始日,期限日,更新日,コメント1",
  "DEMO-1,課題1,詳細1,1,未対応,テスト太郎,2026/01/05,2026/01/20,2026/01/10 09:30,",
  "DEMO-2,課題2,,4,完了,,,,2026/01/12 18:00,",
  "",
].join("\n");

const MTIME = new Date("2026-01-15T03:04:05.000Z");

let dir = "";
let file = "";

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "tmt-csv-"));
  file = path.join(dir, "demo.csv");
  await writeFile(file, CSV);
  await utimes(file, MTIME, MTIME);
});

afterEach(async () => {
  await unlink(file).catch(() => undefined);
  await rmdir(dir).catch(() => undefined);
});

function sourceOf(csv: string): ResolvedSource {
  return {
    sourceId: "backlog:example.backlog.com/projects/DEMO",
    key: "backlog:example.backlog.com/projects/DEMO",
    service: "backlog",
    host: "example.backlog.com",
    url: "https://example.backlog.com/projects/DEMO",
    label: "DEMO",
    csv,
  };
}

describe("fetchBacklogCsv(FR-003、FR-004、FR-016)", () => {
  it("取りきれた結果と、ファイルの更新時刻と、使った課題の数を返す", async () => {
    const result = await fetchBacklogCsv(sourceOf(file));
    expect(result.complete).toBe(true);
    expect(result.next).toBeNull();
    expect(result.modifiedAt).toBe(MTIME.toISOString());
    expect(result.fileCount).toBe(2);
    expect(result.skipped).toBe(0);
    expect(result.tasks.map((t) => t.id).sort()).toEqual([
      "backlog:example.backlog.com/DEMO-1",
      "backlog:example.backlog.com/DEMO-2",
    ]);
    expect(result.reviews).toBeUndefined();
  });

  it("ファイルの書き込み、移動、削除をしない", async () => {
    // 比べる時刻、大きさ、中身は、先に開いた同じファイルから読む
    const handle = await open(file);
    try {
      const before = await handle.stat();
      await fetchBacklogCsv(sourceOf(file));
      const after = await handle.stat();
      expect(after.mtimeMs).toBe(before.mtimeMs);
      expect(after.size).toBe(before.size);
      expect(after.nlink).toBe(before.nlink);
      expect(await handle.readFile("utf8")).toBe(CSV);
      expect(await readdir(path.dirname(file))).toContain(path.basename(file));
    } finally {
      await handle.close();
    }
  });

  it("source.csv がなければ、読めない扱いにする", async () => {
    const withoutCsv: ResolvedSource = {
      sourceId: "backlog:example.backlog.com/projects/DEMO",
      key: "backlog:example.backlog.com/projects/DEMO",
      service: "backlog",
      host: "example.backlog.com",
      url: "https://example.backlog.com/projects/DEMO",
      label: "DEMO",
    };
    await expect(fetchBacklogCsv(withoutCsv)).rejects.toMatchObject({
      error: { kind: "csvUnreadable" },
    });
  });
});

describe("fetchBacklogCsv: 読み込みの約束(FR-011、FR-012、FR-013)", () => {
  const LIMIT = 10 * 1024 * 1024;
  const HEAD = "キー,件名,詳細,状態ID,状態,担当者,開始日,期限日,更新日\n";

  /** ちょうど size バイトの、作り物の CSV にする(詳細を埋めて大きさをそろえる) */
  function csvOfSize(size: number): Buffer {
    const head = Buffer.from(`${HEAD}DEMO-1,件名,`, "utf8");
    const tail = Buffer.from(",1,未対応,,,,2026/01/10 09:30\n", "utf8");
    return Buffer.concat([head, Buffer.alloc(size - head.length - tail.length, "a"), tail]);
  }

  async function unreadable(csv: string): Promise<Error> {
    const error: unknown = await fetchBacklogCsv(sourceOf(csv)).then(
      () => new Error("読めてしまった"),
      (thrown: unknown) => thrown,
    );
    expect(error).toMatchObject({ error: { kind: "csvUnreadable" } });
    return error as Error;
  }

  it("ファイルがなければ読めない扱いで、例外の文にパスを含めない", async () => {
    const missing = path.join(dir, "missing.csv");
    const error = await unreadable(missing);
    expect(error.message).not.toContain(dir);
    expect(error.message).not.toMatch(/ENOENT|errno/i);
  });

  it("フォルダーは読めない扱いにする", async () => {
    const folder = path.join(dir, "folder.csv");
    await mkdir(folder);
    try {
      await unreadable(folder);
    } finally {
      await rmdir(folder);
    }
  });

  it("シンボリックリンクは読めない扱いにする", async () => {
    const link = path.join(dir, "link.csv");
    await symlink(file, link);
    try {
      await unreadable(link);
    } finally {
      await unlink(link);
    }
  });

  it("名前付きパイプは、開かずに読めない扱いにする", async () => {
    const pipe = path.join(dir, "pipe.csv");
    execFileSync("mkfifo", [pipe]);
    try {
      await unreadable(pipe);
    } finally {
      await unlink(pipe);
    }
  });

  it("10 MB ちょうどは読める", async () => {
    await writeFile(file, csvOfSize(LIMIT));
    const result = await fetchBacklogCsv(sourceOf(file));
    expect(result.tasks).toHaveLength(1);
  }, 60_000);

  it("10 MB を超えたら、読めない扱いにする", async () => {
    await writeFile(file, csvOfSize(LIMIT + 1));
    const error = await unreadable(file);
    expect(error.message).not.toContain(dir);
  });

  it("データ行が 10,001 件なら、形の違いでなく読めない扱いにする", async () => {
    const rows = Array.from(
      { length: 10_001 },
      (_, i) => `DEMO-${String(i + 1)},件名,,1,未対応,,,,2026/01/10 09:30`,
    );
    await writeFile(file, `${HEAD}${rows.join("\n")}\n`);
    await unreadable(file);
  });

  it("列が足りなければ csvShape にする", async () => {
    await writeFile(file, "キー,件名\nDEMO-1,件名\n");
    await expect(fetchBacklogCsv(sourceOf(file))).rejects.toMatchObject({
      error: { kind: "csvShape" },
    });
  });
});
