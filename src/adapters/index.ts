// 取得元の種類から、使うアダプターを選ぶ。
import type { ResolvedSource } from "../config/settings";
import { fetchBacklog } from "./backlog";
import { fetchGithub } from "./github";
import { fetchGithubProjects, isGithubProjects } from "./github-projects";
import { fetchGitlab } from "./gitlab";
import { fetchGithubReviews } from "./review-github";
import { fetchGitlabReviews } from "./review-gitlab";
import type { FetchOptions, FetchResult, ReviewResult } from "./types";

/** 残りが 0 なら状態を呼ばず、取れた PR/MR は「不明」、前回から残るものは前回のままにする(FR-004) */
async function readReviews(
  result: FetchResult,
  options: FetchOptions,
  read: () => Promise<ReviewResult>,
): Promise<ReviewResult> {
  if (options.meter?.exhausted !== true) return read();
  return {
    states: new Map(),
    failed: true,
    keepMissing: true,
    forget: new Set(result.tasks.map((task) => task.id)),
  };
}

export async function fetchSource(
  source: ResolvedSource,
  token: string,
  options: FetchOptions,
): Promise<FetchResult> {
  switch (source.service) {
    case "backlog":
      return fetchBacklog(source, token, options);
    case "github": {
      // Projects は、items と一緒に状態を読む。リポジトリは、課題と PR を取り終えたあとに状態を読む(FR-009)
      if (isGithubProjects(source)) return fetchGithubProjects(source, token, options);
      const result = await fetchGithub(source, token, options);
      const reviews = await readReviews(result, options, () =>
        fetchGithubReviews(source, token, options.meter),
      );
      return { ...result, reviews };
    }
    case "gitlab": {
      const result = await fetchGitlab(source, token, options);
      const reviews = await readReviews(result, options, () =>
        fetchGitlabReviews(source, token, options.meter),
      );
      return { ...result, reviews };
    }
  }
}

export { fetchComments } from "./comments";
export type { CommentResult, FetchOptions, FetchResult, ReviewResult } from "./types";
