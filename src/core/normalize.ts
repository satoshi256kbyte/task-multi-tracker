// 3サービスの課題を、共通の Task にそろえる(docs/データ構造.md「共通のタスク」)。
import type { Service, Task } from "./types";

/** アダプターが元の API の値から取り出した、そろえる前の課題 */
export interface RawTask {
  id: string;
  service: Service;
  title: string;
  status: string;
  closed: boolean;
  assignee: string | null;
  start: string | null | undefined;
  due: string | null | undefined;
  url: string;
  updatedAt: string;
}

const DATE_PREFIX = /^(\d{4})-(\d{2})-(\d{2})/;

/** 元の値の日付の部分をそのまま使う。時差で日付がずれないよう、時刻は変換しない。読めなければ null */
export function toDate(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const match = DATE_PREFIX.exec(value);
  if (match === null) return null;
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const valid =
    date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() === Number(month) - 1 &&
    date.getUTCDate() === Number(day);
  return valid ? `${year ?? ""}-${month ?? ""}-${day ?? ""}` : null;
}

/** `url` が `https://` で始まらない課題は Task にしない(docs/品質.md) */
export function normalizeTask(raw: RawTask): Task | null {
  if (!raw.url.startsWith("https://")) return null;
  return {
    id: raw.id,
    service: raw.service,
    title: raw.title,
    status: raw.status,
    closed: raw.closed,
    assignee: raw.assignee,
    start: toDate(raw.start),
    due: toDate(raw.due),
    url: raw.url,
    updatedAt: raw.updatedAt,
  };
}
