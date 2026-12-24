// 外部の返事は信用しない。知っている形だけを取り出す小さな道具。
import { createSourceError, SourceFailure } from "../core/errors";
import { appendCommentRefs } from "../core/merge";

export type Json = Record<string, unknown>;

export function isRecord(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function text(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** 入れ子の値を、文字列としてだけ取り出す。なければ null */
export function textAt(value: unknown, ...keys: string[]): string | null {
  let current = value;
  for (const key of keys) {
    if (!isRecord(current)) return null;
    current = current[key];
  }
  return text(current);
}

export function invalidResponse(sourceLabel: string): SourceFailure {
  return new SourceFailure(createSourceError("invalidResponse", sourceLabel));
}

export function expectArray(json: unknown, sourceLabel: string): unknown[] {
  if (!Array.isArray(json)) throw invalidResponse(sourceLabel);
  return json as unknown[];
}

/** URL のパスの最後の部分 */
export function lastSegment(pathname: string): string {
  return (
    pathname
      .split("/")
      .filter((s) => s !== "")
      .at(-1) ?? ""
  );
}

/** 控えから戻した続きの位置(ページの番号か offset)。0以上の整数でなければ、最初からにする */
export function restResume(resume: string | null | undefined): string | null {
  if (resume === null || resume === undefined) return null;
  return /^\d{1,9}$/.test(resume) ? resume : null;
}

/** タスクごとの参照の表に、コメントから取り出した参照を足す。参照がなければ何もしない */
export function addRefs(refs: Map<string, string[]>, id: string, found: readonly string[]): void {
  if (found.length === 0) return;
  refs.set(id, appendCommentRefs(refs.get(id) ?? [], found));
}
