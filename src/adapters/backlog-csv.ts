// Backlog の CSV の取得元(contracts/csv-source.md)。通信はしない。ファイルを読むだけで、書き込みも移動もしない。
// 失敗の種類だけを投げる。パス、値、例外の文は持たない(FR-012)。
import { constants } from "node:fs";
import { lstat, open } from "node:fs/promises";
import type { FileHandle } from "node:fs/promises";
import type { ResolvedSource } from "../config/settings";
import { decodeCsv, parseBacklogCsv } from "../core/backlog-csv";
import { createSourceError, SourceFailure } from "../core/errors";
import type { CsvFetchResult } from "./types";

function failure(source: ResolvedSource, kind: "csvUnreadable" | "csvShape"): SourceFailure {
  return new SourceFailure(createSourceError(kind, source.label));
}

/** URL の `/projects/<キー>` のキー */
function projectKeyOf(source: ResolvedSource): string {
  return new URL(source.url).pathname.split("/").at(-1) ?? "";
}

/** 読むのは 10 MB まで。超えたかを知るため、1バイト多く読む */
const MAX_BYTES = 10 * 1024 * 1024;

/** 先頭から最大 limit バイトを読む。ファイルが読んでいる間に大きくなっても、それ以上は読まない */
async function readUpTo(handle: FileHandle, limit: number): Promise<Buffer> {
  const buffer = Buffer.alloc(limit);
  let total = 0;
  while (total < limit) {
    const { bytesRead } = await handle.read(buffer, total, limit - total, total);
    if (bytesRead === 0) break;
    total += bytesRead;
  }
  return buffer.subarray(0, total);
}

export async function fetchBacklogCsv(source: ResolvedSource): Promise<CsvFetchResult> {
  if (source.csv === undefined) throw failure(source, "csvUnreadable");
  let bytes: Buffer;
  let modifiedAt: string;
  try {
    if (!(await lstat(source.csv)).isFile()) throw failure(source, "csvUnreadable");
    // 検査のあとに差し替えられても、リンクは辿らず、パイプで止まらない
    const handle = await open(
      source.csv,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    try {
      const opened = await handle.stat();
      if (!opened.isFile()) throw failure(source, "csvUnreadable");
      modifiedAt = opened.mtime.toISOString();
      bytes = await readUpTo(handle, MAX_BYTES + 1);
      if (bytes.length > MAX_BYTES) throw failure(source, "csvUnreadable");
    } finally {
      await handle.close();
    }
  } catch (thrown) {
    throw thrown instanceof SourceFailure ? thrown : failure(source, "csvUnreadable");
  }
  const parsed = parseBacklogCsv(decodeCsv(bytes), {
    host: source.host,
    projectKey: projectKeyOf(source),
  });
  if (parsed === "tooManyRows") throw failure(source, "csvUnreadable");
  if (parsed === "shape") throw failure(source, "csvShape");
  return {
    tasks: parsed.tasks,
    complete: true,
    next: null,
    skipped: parsed.skipped,
    fileCount: parsed.tasks.length,
    modifiedAt,
  };
}
