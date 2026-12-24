// 取得元の種類から、使うアダプターを選ぶ。
import type { ResolvedSource } from "../config/settings";
import { fetchBacklog } from "./backlog";
import { fetchGithub } from "./github";
import { fetchGithubProjects, isGithubProjects } from "./github-projects";
import { fetchGitlab } from "./gitlab";
import type { FetchOptions, FetchResult } from "./types";

export async function fetchSource(
  source: ResolvedSource,
  token: string,
  options: FetchOptions,
): Promise<FetchResult> {
  switch (source.service) {
    case "backlog":
      return fetchBacklog(source, token, options);
    case "github":
      return isGithubProjects(source)
        ? fetchGithubProjects(source, token, options)
        : fetchGithub(source, token, options);
    case "gitlab":
      return fetchGitlab(source, token, options);
  }
}

export { fetchComments } from "./comments";
export type { CommentResult, FetchOptions, FetchResult } from "./types";
