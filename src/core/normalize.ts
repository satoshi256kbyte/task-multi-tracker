// 3サービスの課題を、共通の Task にそろえる(docs/データ構造.md「共通のタスク」)。
import type { Service, Task, TaskKind } from "./types";

/** アダプターが元の API の値から取り出した、そろえる前の課題 */
export interface RawTask {
  id: string;
  kind: TaskKind;
  service: Service;
  title: string;
  status: string;
  closed: boolean;
  assignee: string | null;
  start: string | null | undefined;
  due: string | null | undefined;
  closedAt?: string | null | undefined;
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
    kind: raw.kind,
    service: raw.service,
    title: raw.title,
    status: raw.status,
    closed: raw.closed,
    assignee: raw.assignee,
    // プルリクエストとマージリクエストの開始日と期限は、いつも空(FR-007)
    start: raw.kind === "issue" ? toDate(raw.start) : null,
    due: raw.kind === "issue" ? toDate(raw.due) : null,
    // 完了日は、完了した課題だけが持つ。再び開かれた課題は、新しい応答で closed が false になるので null(FR-006)
    closedAt: raw.kind === "issue" && raw.closed ? toDate(raw.closedAt) : null,
    url: raw.url,
    updatedAt: raw.updatedAt,
    // 参照は、アダプターが題名と本文から作って持たせる(extractRefs)。コメントと状態は取得では読まない
    refs: [],
    commentRefs: [],
    review: null,
  };
}

/** 元のサービスの、プルリクエストかマージリクエストの状態 */
export interface PullState {
  /** `open`、`OPEN`、`opened`、`closed`、`CLOSED`、`locked`、`merged`、`MERGED` など */
  state: string;
  /** GitHub の `merged_at` がある */
  merged: boolean;
  draft: boolean;
}

/** FR-005 の表。GitHub と GitLab で同じ規則。既知でない値は固定の「不明」にして、完了にしない */
export function normalizePullStatus(input: PullState): { status: string; closed: boolean } {
  const state = input.state.toLowerCase();
  if (input.merged || state === "merged") return { status: "merged", closed: true };
  if (state === "closed") return { status: "closed", closed: true };
  if (state === "locked") return { status: "locked", closed: false };
  if (state === "open" || state === "opened") {
    if (input.draft) return { status: "draft", closed: false };
    return { status: state, closed: false };
  }
  return { status: "不明", closed: false };
}
