// 課題と、プルリクエストかマージリクエストのつながりを、参照から決める(docs/データ構造.md「タスクのつながり」)。
import type { Task } from "./types";

export type LinkStrength = "body" | "comment";

export interface Link {
  issueId: string;
  branchId: string;
  strength: LinkStrength;
}

type Linkable = Pick<Task, "id" | "kind" | "refs" | "commentRefs">;

const KEY_PREFIX = "backlog-key:";

/**
 * つながりを作る。保存はしない。参照の索引を作ってから引くので、タスクの数に比例する。
 * 結果は課題の id、枝の id の順に並べる(入力の順番に左右されない)。
 */
export function buildLinks(tasks: readonly Linkable[]): Link[] {
  // 同じ id が複数あるときは、参照を合わせる
  const byId = new Map<
    string,
    { kind: Task["kind"]; refs: Set<string>; commentRefs: Set<string> }
  >();
  for (const task of tasks) {
    const entry = byId.get(task.id) ?? { kind: task.kind, refs: new Set(), commentRefs: new Set() };
    for (const ref of task.refs) entry.refs.add(ref);
    for (const ref of task.commentRefs) entry.commentRefs.add(ref);
    byId.set(task.id, entry);
  }
  // Backlog の課題を、課題キーから引く索引
  const backlogByKey = new Map<string, string[]>();
  for (const [id, entry] of byId) {
    if (entry.kind !== "issue" || !id.startsWith("backlog:")) continue;
    const key = id.slice(id.lastIndexOf("/") + 1);
    backlogByKey.set(key, [...(backlogByKey.get(key) ?? []), id]);
  }
  const targets = (ref: string): string[] => {
    if (!ref.startsWith(KEY_PREFIX)) return byId.has(ref) ? [ref] : [];
    const found = backlogByKey.get(ref.slice(KEY_PREFIX.length)) ?? [];
    return found.length === 1 ? found : [];
  };

  const pairs = new Map<string, Link>();
  const add = (fromId: string, toId: string, strength: LinkStrength): void => {
    const from = byId.get(fromId);
    const to = byId.get(toId);
    if (from === undefined || to === undefined) return;
    if ((from.kind === "issue") === (to.kind === "issue")) return;
    const issueId = from.kind === "issue" ? fromId : toId;
    const branchId = from.kind === "issue" ? toId : fromId;
    const key = `${issueId}\u0000${branchId}`;
    const old = pairs.get(key);
    if (old === undefined || (old.strength === "comment" && strength === "body")) {
      pairs.set(key, { issueId, branchId, strength });
    }
  };
  for (const [id, entry] of byId) {
    for (const ref of entry.refs) for (const target of targets(ref)) add(id, target, "body");
    for (const ref of entry.commentRefs) {
      for (const target of targets(ref)) add(id, target, "comment");
    }
  }
  return [...pairs.values()].sort(
    (a, b) => compare(a.issueId, b.issueId) || compare(a.branchId, b.branchId),
  );
}

function compare(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}
