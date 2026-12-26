// Backlog の CSV を課題にする純粋な関数(docs/外部API.md「Backlog の CSV」)。ファイルは読まない。
import { parse } from "csv-parse/sync";
import { MAX_REFS, extractRefs } from "./refs";
import type { Task } from "./types";

export interface CsvSource {
  host: string;
  projectKey: string;
}

export type CsvRow = Record<string, string>;

export interface ParsedCsv {
  tasks: Task[];
  /** 検査で飛ばした行の数 */
  skipped: number;
}

const REQUIRED = [
  "キー",
  "件名",
  "状態ID",
  "状態",
  "担当者",
  "開始日",
  "期限日",
  "更新日",
] as const;
/** コメントの列は 200 件まで(公式の上限) */
const MAX_COMMENTS = 200;
const COMMENT_COLUMN = /^コメント([1-9][0-9]*)$/;
const KEY_FORM = /^([A-Z][A-Z0-9_]*)-([0-9]+)$/;
const DATE = /^([0-9]{4})\/([0-9]{2})\/([0-9]{2})$/;
const DATE_TIME = /^([0-9]{4})\/([0-9]{2})\/([0-9]{2}) ([0-9]{2}):([0-9]{2})$/;
const CLOSED_STATUS_ID = 4;
/** データ行(ヘッダーを除く)の上限 */
export const MAX_DATA_ROWS = 10_000;

/** UTF-8 で読み、読めなければ Shift_JIS で読む。先頭の BOM は外す */
export function decodeCsv(bytes: Uint8Array): string {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("shift_jis").decode(bytes);
  }
  return text.startsWith("\uFEFF") ? text.slice(1) : text;
}

/** 値の中の文字の `\n` を改行に戻す */
function unescapeNewlines(value: string): string {
  return value.replaceAll("\\n", "\n");
}

function validDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/** `YYYY/MM/DD` を `YYYY-MM-DD` にする。決まった形でなければ null */
function toDay(value: string): string | null {
  const match = DATE.exec(value);
  if (match === null) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (!validDate(year, month, day)) return null;
  return `${match[1] ?? ""}-${match[2] ?? ""}-${match[3] ?? ""}`;
}

/** `YYYY/MM/DD HH:MM` を、PC の時差の時刻として読み、ISO 8601 にする。決まった形でなければ null */
function toInstant(value: string): string | null {
  const match = DATE_TIME.exec(value);
  if (match === null) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  if (!validDate(year, month, day) || hour > 23 || minute > 59) return null;
  return new Date(year, month - 1, day, hour, minute).toISOString();
}

/** 1行を課題にする。検査に通らなければ "skip"(値は持たない) */
export function rowToTask(row: CsvRow, source: CsvSource): Task | "skip" {
  const key = row["キー"] ?? "";
  const keyMatch = KEY_FORM.exec(key);
  if (keyMatch === null || keyMatch[1] !== source.projectKey) return "skip";
  const title = unescapeNewlines(row["件名"] ?? "");
  if (title === "") return "skip";
  const statusText = row["状態ID"] ?? "";
  if (!/^[0-9]+$/.test(statusText)) return "skip";
  const updatedAt = toInstant(row["更新日"] ?? "");
  if (updatedAt === null) return "skip";
  const startText = row["開始日"] ?? "";
  const dueText = row["期限日"] ?? "";
  const start = startText === "" ? null : toDay(startText);
  const due = dueText === "" ? null : toDay(dueText);
  if ((startText !== "" && start === null) || (dueText !== "" && due === null)) return "skip";

  const id = `backlog:${source.host}/${key}`;
  const assignee = row["担当者"] ?? "";
  const commentRefs: string[] = [];
  const seen = new Set<string>();
  for (let n = 1; n <= MAX_COMMENTS; n += 1) {
    const comment = row[`コメント${String(n)}`];
    if (comment === undefined || comment === "") continue;
    for (const ref of extractRefs(unescapeNewlines(comment), id)) {
      if (seen.has(ref) || commentRefs.length >= MAX_REFS) continue;
      seen.add(ref);
      commentRefs.push(ref);
    }
  }
  return {
    id,
    kind: "issue",
    service: "backlog",
    title,
    status: row["状態"] ?? "",
    closed: Number(statusText) === CLOSED_STATUS_ID,
    // 完了日の列はないので、API と同じく null(010 の plan)
    closedAt: null,
    assignee: assignee === "" ? null : assignee,
    start,
    due,
    url: `https://${source.host}/view/${key}`,
    updatedAt,
    refs: extractRefs(`${title}\n${unescapeNewlines(row["詳細"] ?? "")}`, id),
    commentRefs,
    review: null,
  };
}

/** 文字列を課題にする。形が違えば "shape"、データ行が上限を超えれば "tooManyRows" */
export function parseBacklogCsv(
  text: string,
  source: CsvSource,
): ParsedCsv | "shape" | "tooManyRows" {
  let records: string[][];
  try {
    const parsed: unknown = parse(text, {
      relax_column_count: true,
      skip_empty_lines: true,
      bom: true,
    });
    records = parsed as string[][];
  } catch {
    return "shape";
  }
  const header = records[0];
  if (header === undefined || REQUIRED.some((name) => !header.includes(name))) return "shape";
  const dataRows = records.slice(1);
  if (dataRows.length > MAX_DATA_ROWS) return "tooManyRows";
  if (dataRows.length === 0) return { tasks: [], skipped: 0 };

  const columns = header.map((name, index) => ({ name, index }));
  const byId = new Map<string, Task>();
  let skipped = 0;
  for (const cells of dataRows) {
    const row: CsvRow = {};
    for (const { name, index } of columns) {
      const comment = COMMENT_COLUMN.exec(name);
      if (comment !== null && Number(comment[1]) > MAX_COMMENTS) continue;
      row[name] = cells[index] ?? "";
    }
    const task = rowToTask(row, source);
    if (task === "skip") {
      skipped += 1;
      continue;
    }
    const earlier = byId.get(task.id);
    if (earlier === undefined || earlier.updatedAt < task.updatedAt) byId.set(task.id, task);
  }
  if (byId.size === 0) return "shape";
  return { tasks: [...byId.values()], skipped };
}
