// コメントの取得の入口(contracts/comment-fetch.md)。取得元の種類で振り分ける。
// コメントの文は返さず、参照だけを返す(R-04、FR-008)。
import type { ResolvedSource } from "../config/settings";
import { fetchBacklogComments } from "./backlog";
import { fetchGithubComments } from "./github";
import { isGithubProjects } from "./github-projects";
import { fetchGitlabComments } from "./gitlab";
import type { CallMeter } from "./http";
import type { CommentResult } from "./types";

export async function fetchComments(
  source: ResolvedSource,
  token: string,
  since: string | null,
  meter?: CallMeter,
): Promise<CommentResult> {
  switch (source.service) {
    case "backlog":
      return fetchBacklogComments(source, token, since, meter);
    case "github":
      // Projects は取らない。題名と本文だけで見つける(FR-004)
      return isGithubProjects(source)
        ? { refs: new Map(), next: since, status: "done" }
        : fetchGithubComments(source, token, since, meter);
    case "gitlab":
      return fetchGitlabComments(source, token, since, meter);
  }
}
