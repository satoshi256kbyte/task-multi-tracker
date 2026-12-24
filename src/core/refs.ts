// 題名、本文、コメントの文から、ほかのタスクへの参照を取り出す(docs/データ構造.md「参照の取り出し」)。
import type { Task } from "./types";

/** 読むのは文の先頭からここまで(FR-001) */
export const MAX_TEXT_LENGTH = 10_000;
/** 1タスクあたりの参照の数(FR-001、FR-003) */
export const MAX_REFS = 50;

const KEY = "[A-Z][A-Z0-9_]*-[0-9]+";
const URL_PATTERN = /https?:\/\/[^\s)>\]]+/g;
const NUMBER_PATTERN = /(?<![A-Za-z0-9/&])([#!])([0-9]{1,9})(?![A-Za-z0-9])/g;
const KEY_PATTERN = new RegExp(`(?<![A-Za-z0-9_])(${KEY})(?![A-Za-z0-9_])`, "g");

const BACKLOG_VIEW = new RegExp(`^/view/(${KEY})/?$`, "i");
const GITLAB_PATH = /^\/(.+?)\/-\/(issues|merge_requests)\/([0-9]+)(?:\/|$)/;
const GITHUB_PATH = /^\/([^/]+\/[^/]+)\/(?:issues|pull)\/([0-9]+)(?:\/|$)/;

const ID_FORM = /^(?:github|gitlab):[^\s#!]+[#!][0-9]+$/;
const BACKLOG_ID_FORM = new RegExp(`^backlog:[^\\s/]+/${KEY}$`);
const KEY_FORM = new RegExp(`^backlog-key:${KEY}$`);

/** 参照の形(タスクの `id` の形か `backlog-key:` の形)か */
export function isRef(value: string): boolean {
  return ID_FORM.test(value) || BACKLOG_ID_FORM.test(value) || KEY_FORM.test(value);
}

/** タスクのページの URL を、タスクの `id` の形に直す。3つのどれでもなければ null */
function urlToId(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const host = url.host.toLowerCase();
  const path = url.pathname.toLowerCase();
  const view = BACKLOG_VIEW.exec(url.pathname);
  if (view?.[1] !== undefined) return `backlog:${host}/${view[1].toUpperCase()}`;
  const lab = GITLAB_PATH.exec(path);
  if (lab !== null) {
    return `gitlab:${host}/${lab[1] ?? ""}${lab[2] === "issues" ? "#" : "!"}${lab[3] ?? ""}`;
  }
  const hub = GITHUB_PATH.exec(path);
  if (hub !== null) return `github:${host}/${hub[1] ?? ""}#${hub[2] ?? ""}`;
  return null;
}

/** 文があるタスクの取得元(`#n` と `!n` の前)。GitHub と GitLab の `id` だけが持つ */
function sourceOf(ownId: string): string | null {
  const match = /^((?:github|gitlab):.+)[#!][0-9]+$/.exec(ownId);
  return match?.[1] ?? null;
}

/**
 * 文から参照を取り出す。自分自身(`own` はその文があるタスクの `id`)と重複は除き、先に出た50件までにする。
 * 順番は、URL、`#n` と `!n`、課題キーの順。どんな文字列でも、結果は参照の形だけになる
 */
export function extractRefs(text: string, own: string): string[] {
  let rest = text.slice(0, MAX_TEXT_LENGTH);
  const found: string[] = [];
  for (const match of rest.matchAll(URL_PATTERN)) {
    const id = urlToId(match[0].replace(/[.,;:!?'"]+$/, ""));
    if (id !== null) found.push(id);
  }
  // URL の中の `#` や課題キーを、別の参照として読まない
  rest = rest.replace(URL_PATTERN, " ");

  const source = sourceOf(own);
  const isGitlab = own.startsWith("gitlab:");
  if (source !== null) {
    for (const match of rest.matchAll(NUMBER_PATTERN)) {
      if (match[1] === "!" && !isGitlab) continue;
      found.push(`${source}${match[1] ?? ""}${match[2] ?? ""}`);
    }
  }
  for (const match of rest.matchAll(KEY_PATTERN)) found.push(`backlog-key:${match[1] ?? ""}`);

  const ownKey = /^backlog:[^/]+\/(.+)$/.exec(own)?.[1];
  const refs: string[] = [];
  const seen = new Set<string>([own]);
  if (ownKey !== undefined) seen.add(`backlog-key:${ownKey}`);
  for (const ref of found) {
    if (seen.has(ref)) continue;
    seen.add(ref);
    refs.push(ref);
    if (refs.length === MAX_REFS) break;
  }
  return refs;
}

/** 取得したタスクに `refs` を持たせる(コメントの参照は、取得したあとの更新で足す) */
export function withRefs(task: Task | null, text: string): Task | null {
  return task === null ? null : { ...task, refs: extractRefs(text, task.id) };
}
