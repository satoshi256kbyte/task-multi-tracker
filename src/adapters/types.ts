// 4つのアダプターが共有する入口と出口。失敗は SourceFailure で投げる(src/core/errors.ts)。
import type { ResolvedSource } from "../config/settings";
import type { Task } from "../core/types";

/** GitLab で、課題とマージリクエストのどちらを取っているか */
export type FetchStream = "issues" | "merge_requests";

export interface FetchOptions {
  /** 前回の取得を始めた時刻(ISO 8601)。一度も取っていなければ null で、全件を取る */
  since: string | null;
  /** 全部取り直し。古い順に取り、`since` は使わない。`resume` は前回の続きの位置で、最初からなら null */
  refetch?: { resume: string | null; stream?: FetchStream };
}

export interface FetchResult {
  tasks: Task[];
  /** ページの上限に届かずに取りきれたか */
  complete: boolean;
  /** 上限で止まったときの、次に取る位置。取りきれたら null */
  next: string | null;
  /** 全部取り直しで止まったとき、続きがどちらの途中か。GitLab 以外は付けない(課題として扱う) */
  stream?: FetchStream;
}

export type SourceFetcher = (
  source: ResolvedSource,
  token: string,
  options: FetchOptions,
) => Promise<FetchResult>;
