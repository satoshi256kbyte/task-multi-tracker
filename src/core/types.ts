// 型の正本は docs/データ構造.md。ここはその写しで、ここだけで型を足さない。

export type Service = "backlog" | "github" | "gitlab";

/** 呼び出しの種類。課題(PR と MR を含む)、状態、コメント */
export type CallKind = "issues" | "reviews" | "comments";

/** 取得元の1回の取得で出した呼び出しの数。メモリの中だけで持つ(data-model.md) */
export interface CallUsage {
  total: number;
  byKind: Record<CallKind, number>;
  /** 最後に読めた残り。読めなければ null */
  remaining: number | null;
}

export type TaskKind = "issue" | "pull_request" | "merge_request";

export interface Task {
  /** サービスと取得元と番号で一意。例: "github:github.com/org/repo-a#12" */
  id: string;
  /** 課題、GitHub のプルリクエスト、GitLab のマージリクエスト。Backlog はいつも issue */
  kind: TaskKind;
  service: Service;
  title: string;
  /** 元のサービスの言葉のまま */
  status: string;
  /** 完了しているか。並べ替えと色分けに使う */
  closed: boolean;
  assignee: string | null;
  /** YYYY-MM-DD か null */
  start: string | null;
  /** YYYY-MM-DD か null */
  due: string | null;
  /** 完了した日(YYYY-MM-DD)。完了していない、再び開かれた、取れない、PR と MR は null */
  closedAt: string | null;
  /** https:// で始まる */
  url: string;
  /** ISO 8601。差分の統合に使う */
  updatedAt: string;
  /** 題名、本文(GitLab のマージリクエストはブランチ名も)にある参照。50件まで(docs/データ構造.md) */
  refs: string[];
  /** コメントにある参照。50件まで */
  commentRefs: string[];
  /** 開いているプルリクエストとマージリクエストの状態。この機能(004)ではいつも null */
  review: PullRequestState | null;
}

export interface PullRequestState {
  approval: "approved" | "changes_requested" | "none";
  ci: "success" | "failure" | "running" | null;
  conflict: boolean | null;
}

export interface RefetchProgress {
  /** 全部取り直しの1回目を始めた時刻(ISO 8601) */
  startedAt: string;
  /** 次に取る位置。REST はページの番号、GraphQL は endCursor */
  next: string;
  /** GitLab で、課題とマージリクエストのどちらの途中か。ほかのサービスは "issues" */
  stream: "issues" | "merge_requests";
  /** この全部取り直しの回で、これまでに取れたタスクの id */
  seenIds: string[];
}

export interface SourceCache {
  /** 最後に取得を始めた時刻(ISO 8601) */
  fetchedAt: string;
  /** ページの上限に届かずに取りきれたか */
  complete: boolean;
  tasks: Task[];
  /** コメントを読んだところまで。まだ読んでいなければ null */
  commentsSince: string | null;
  /** 全部取り直しの途中ならその続き。途中でなければ null */
  refetch: RefetchProgress | null;
}

export interface CacheFile {
  version: 5;
  /** キーは "backlog:example.backlog.com/PROJ_A" など、取得元ごとに一意 */
  sources: Record<string, SourceCache>;
}
