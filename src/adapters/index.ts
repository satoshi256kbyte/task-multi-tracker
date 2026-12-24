// 取得元の種類から、使うアダプターを選ぶ。
import type { ResolvedSource } from "../config/settings";
import { fetchBacklog } from "./backlog";
import { fetchGithub } from "./github";
import { fetchGithubProjects, isGithubProjects } from "./github-projects";
import { fetchGitlab } from "./gitlab";
import { fetchGithubReviews } from "./review-github";
import { fetchGitlabReviews } from "./review-gitlab";
import type { FetchOptions, FetchResult } from "./types";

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
      return { ...result, reviews: await fetchGithubReviews(source, token) };
    }
    case "gitlab": {
      const result = await fetchGitlab(source, token, options);
      return { ...result, reviews: await fetchGitlabReviews(source, token) };
    }
  }
}

export { fetchComments } from "./comments";
export type { CommentResult, FetchOptions, FetchResult, ReviewResult } from "./types";
