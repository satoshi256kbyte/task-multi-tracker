// 取得元の種類から、使うアダプターを選ぶ。
import type { ResolvedSource } from "../config/settings";
import { fetchBacklog } from "./backlog";
import { fetchGithub } from "./github";
import { fetchGithubProjects } from "./github-projects";
import { fetchGitlab } from "./gitlab";
import type { FetchOptions, FetchResult } from "./types";

const PROJECTS_PATH = /^\/(orgs|users)\/[^/]+\/projects\/\d+$/;

export async function fetchSource(
  source: ResolvedSource,
  token: string,
  options: FetchOptions,
): Promise<FetchResult> {
  switch (source.service) {
    case "backlog":
      return fetchBacklog(source, token, options);
    case "github":
      return PROJECTS_PATH.test(new URL(source.url).pathname)
        ? fetchGithubProjects(source, token, options)
        : fetchGithub(source, token, options);
    case "gitlab":
      return fetchGitlab(source, token, options);
  }
}

export type { FetchOptions, FetchResult } from "./types";
