// 4つのアダプターが共有する入口と出口。失敗は SourceFailure で投げる(src/core/errors.ts)。
import type { ResolvedSource } from "../config/settings";
import type { PullRequestState, Task } from "../core/types";

/** GitLab で、課題とマージリクエストのどちらを取っているか */
export type FetchStream = "issues" | "merge_requests";

export interface FetchOptions {
  /** 前回の取得を始めた時刻(ISO 8601)。一度も取っていなければ null で、全件を取る */
  since: string | null;
  /** 全部取り直し。古い順に取り、`since` は使わない。`resume` は前回の続きの位置で、最初からなら null */
  refetch?: { resume: string | null; stream?: FetchStream };
}

/** 開いている PR/MR の状態の読み取りの結果(docs/外部API.md)。課題の取得とは別に失敗できる */
export interface ReviewResult {
  /** タスクの id ごとの状態。取得に失敗したら null。読めなかったものは入れない */
  states: ReadonlyMap<string, PullRequestState> | null;
  /** 取得の失敗、または上限で読めないものがある。画面のエラー行になる(reviewFailed) */
  failed: boolean;
  /** 今回読んでいない開いているものの前の値を残す(Projects の全部取り直しの途中)。未設定は false */
  keepMissing?: boolean;
}

export interface FetchResult {
  tasks: Task[];
  /** ページの上限に届かずに取りきれたか */
  complete: boolean;
  /** 上限で止まったときの、次に取る位置。取りきれたら null */
  next: string | null;
  /** 全部取り直しで止まったとき、続きがどちらの途中か。GitLab 以外は付けない(課題として扱う) */
  stream?: FetchStream;
  /** 開いている PR/MR の状態。Backlog は付けない */
  reviews?: ReviewResult;
}

export type SourceFetcher = (
  source: ResolvedSource,
  token: string,
  options: FetchOptions,
) => Promise<FetchResult>;

/** コメントの取得の結果(contracts/comment-fetch.md)。コメントの文は入れず、参照だけを返す(FR-008) */
export interface CommentResult {
  /** 参照があったタスクの `id` と、そのコメントにあった参照。読んだ順 */
  refs: Map<string, string[]>;
  /** 続きの位置(`commentsSince`)。何も読まなければ入力のまま */
  next: string | null;
  /** `partial` はページの上限に届いて止まったこと */
  status: "done" | "partial";
}

export type CommentFetcher = (
  source: ResolvedSource,
  token: string,
  since: string | null,
) => Promise<CommentResult>;
