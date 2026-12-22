// GitLab(docs/外部API.md「GitLab」)。認証は PRIVATE-TOKEN ヘッダー。
import type { ResolvedSource } from "../config/settings";
import { normalizeTask } from "../core/normalize";
import type { Task } from "../core/types";
import { collectPages, requestJson, type HttpContext } from "./http";
import { expectArray, isRecord, restResume, text, textAt } from "./json";
import type { FetchOptions, FetchResult } from "./types";

const PER_PAGE = 100;

function toTask(raw: unknown, source: ResolvedSource): Task | null {
  if (!isRecord(raw)) return null;
  const iid = raw["iid"];
  const title = text(raw["title"]);
  const state = text(raw["state"]);
  const url = text(raw["web_url"]);
  const updatedAt = text(raw["updated_at"]);
  if (typeof iid !== "number" || title === null || state === null) return null;
  if (url === null || updatedAt === null) return null;
  return normalizeTask({
    id: `gitlab:${source.host}${new URL(source.url).pathname}#${String(iid)}`,
    service: "gitlab",
    title,
    status: state,
    closed: state === "closed",
    assignee: textAt(raw, "assignee", "username"),
    start: null,
    due: text(raw["due_date"]),
    url,
    updatedAt,
  });
}

export async function fetchGitlab(
  source: ResolvedSource,
  token: string,
  options: FetchOptions,
): Promise<FetchResult> {
  const { protocol, pathname } = new URL(source.url);
  const base = `${protocol}//${source.host}/api/v4`;
  const ctx: HttpContext = {
    allowedHost: source.host,
    sourceLabel: source.label,
    headers: { "PRIVATE-TOKEN": token },
  };
  const projectId = encodeURIComponent(pathname.replace(/^\/+/, ""));

  const pages = await collectPages<Task>(async (position) => {
    const page = position === null ? 1 : Number(position);
    const query = new URLSearchParams({
      scope: "all",
      per_page: String(PER_PAGE),
      page: String(page),
    });
    if (options.refetch !== undefined) {
      query.set("order_by", "created_at");
      query.set("sort", "asc");
    } else if (options.since !== null) {
      query.set("updated_after", options.since);
    }
    const { json } = await requestJson(
      ctx,
      `${base}/projects/${projectId}/issues?${query.toString()}`,
    );
    const raw = expectArray(json, source.label);
    const items = raw.flatMap((r) => toTask(r, source) ?? []);
    return { items, next: raw.length < PER_PAGE ? null : String(page + 1) };
  }, restResume(options.refetch?.resume));
  // 全部取り直しの続きは、止まったページの1つ前から
  const next =
    options.refetch !== undefined && pages.next !== null
      ? String(Number(pages.next) - 1)
      : pages.next;
  return { tasks: pages.items, complete: pages.complete, next };
}
