// 課題の画面に見せる内容を決める。保存した内容(控え)だけから作り、通信はしない(FR-003)。
import { buildAssigneeIndex, resolve } from "./assignee";
import type { AssigneeEntry, AssigneeIndex, Member } from "./assignee";
import type { SourceErrorKind } from "./errors";
import { buildLinks } from "./links";
import type { CommentStatus, SourceStatus, StateMessage, TaskView, ViewScope } from "./messages";
import { fetchedAtOf, mergeAcrossSources } from "./merge";
import { sortTasks } from "./sort";
import type { CacheFile, Service, Task } from "./types";

/** 案件の取得元のうち、画面に必要なもの。設定の検査の結果から作る */
export interface SourceInfo {
  key: string;
  service: Service;
  label: string;
}

/** Webview の中で持つ、いま見せている範囲。サービスの印と「案件の全部を見る」で変わる */
export interface ViewFilter {
  services: readonly Service[];
  /** null なら、サービスの中の全取得元 */
  sourceKey: string | null;
}

/** 取得元ごとの、直近の更新で起きた失敗。メモリの中だけで持ち、控えには入れない(FR-014) */
export type SourceErrors = ReadonlyMap<
  string,
  { kind: SourceErrorKind; status?: number; envNames?: string[]; waitMinutes?: number }
>;

/** 更新の範囲(案件、サービス、取得元)に入る取得元だけを選ぶ(FR-004) */
export function sourcesInScope<S extends { key: string; service: Service }>(
  sources: readonly S[],
  scope: ViewScope,
): S[] {
  switch (scope.kind) {
    case "project":
      return [...sources];
    case "service":
      return sources.filter((s) => s.service === scope.service);
    case "source":
      return sources.filter((s) => s.key === scope.sourceKey);
  }
}

const SERVICE_ORDER: readonly Service[] = ["backlog", "github", "gitlab"];

/** Task から url を外す。Webview は id だけを持つ(FR-009) */
function toView(task: Task, source: SourceInfo, index: AssigneeIndex): TaskView {
  const person = resolve(index, task.assignee);
  return {
    id: task.id,
    kind: task.kind,
    service: task.service,
    title: task.title,
    status: task.status,
    closed: task.closed,
    start: task.start,
    due: task.due,
    closedAt: task.closedAt,
    updatedAt: task.updatedAt,
    review: task.review,
    sourceKey: source.key,
    sourceLabel: source.label,
    assigneeName: person.name,
    assigneeTip: person.tip,
  };
}

/** 全案件の控えから索引を作る。同じ取得元を共有する案件は、課題の id で1件にして数える(R-06) */
function indexOf(cache: CacheFile, members: readonly Member[]): AssigneeIndex {
  const seen = new Set<string>();
  const entries: AssigneeEntry[] = [];
  for (const entry of Object.values(cache.sources)) {
    for (const task of entry.tasks) {
      if (seen.has(task.id)) continue;
      seen.add(task.id);
      entries.push({ assignee: task.assignee, service: task.service });
    }
  }
  return buildAssigneeIndex(entries, members);
}

/**
 * 案件の全取得元の課題と状態を、並び順どおりに作る。範囲(scope)は最初の絞り込みを決めるだけで、
 * 他のサービスを足したり案件全体へ戻したりできるよう、課題は案件の全部を持つ。
 */
export function buildState(
  projectName: string,
  scope: ViewScope,
  sources: readonly SourceInfo[],
  cache: CacheFile,
  refreshing: boolean,
  errors: SourceErrors = new Map(),
  members: readonly Member[] = [],
  comments: ReadonlyMap<string, CommentStatus> = new Map(),
  reviewFailed: ReadonlySet<string> = new Set(),
  incompleteWaits: ReadonlyMap<string, number> = new Map(),
): StateMessage {
  const index = indexOf(cache, members);
  const views: TaskView[] = [];
  const stored: Task[] = [];
  const statuses: SourceStatus[] = [];
  for (const source of sources) {
    const entry = cache.sources[source.key];
    const error = errors.get(source.key);
    const status: SourceStatus = {
      sourceKey: source.key,
      sourceLabel: source.label,
      service: source.service,
      fetchedAt: fetchedAtOf(entry),
      error: error ?? null,
    };
    if (entry?.complete === false) {
      status.incomplete = true;
      const wait = incompleteWaits.get(source.key);
      if (wait !== undefined) status.incompleteWaitMinutes = wait;
    }
    const commentStatus = comments.get(source.key);
    if (commentStatus !== undefined) status.comments = commentStatus;
    if (reviewFailed.has(source.key)) status.reviewFailed = true;
    statuses.push(status);
    for (const task of entry?.tasks ?? []) {
      views.push(toView(task, source, index));
      stored.push(task);
    }
  }
  return {
    type: "state",
    projectName,
    scope,
    tasks: sortTasks(mergeAcrossSources(views)),
    sources: statuses,
    links: buildLinks(stored),
    refreshing,
  };
}

/** 画面を開いたときの絞り込み。案件は全サービス、サービスはそのサービス、取得元はその取得元 */
export function initialFilter(scope: ViewScope, sources: readonly SourceStatus[]): ViewFilter {
  switch (scope.kind) {
    case "project":
      return {
        services: SERVICE_ORDER.filter((s) => sources.some((x) => x.service === s)),
        sourceKey: null,
      };
    case "service":
      return { services: [scope.service], sourceKey: null };
    case "source": {
      const found = sources.find((s) => s.sourceKey === scope.sourceKey);
      return { services: found === undefined ? [] : [found.service], sourceKey: scope.sourceKey };
    }
  }
}

function inFilter(item: { service: Service; sourceKey: string }, filter: ViewFilter): boolean {
  return (
    filter.services.includes(item.service) &&
    (filter.sourceKey === null || filter.sourceKey === item.sourceKey)
  );
}

export function applyFilter(tasks: readonly TaskView[], filter: ViewFilter): TaskView[] {
  return tasks.filter((task) => inFilter(task, filter));
}

export function visibleSources(
  sources: readonly SourceStatus[],
  filter: ViewFilter,
): SourceStatus[] {
  return sources.filter((source) => inFilter(source, filter));
}

/** 見せている範囲の `fetchedAt` の一番古いもの。一度も取っていない取得元が1つでもあれば null */
export function lastRefreshed(sources: readonly SourceStatus[]): string | null {
  let oldest: string | null = null;
  for (const source of sources) {
    if (source.fetchedAt === null) return null;
    if (oldest === null || Date.parse(source.fetchedAt) < Date.parse(oldest)) {
      oldest = source.fetchedAt;
    }
  }
  return oldest;
}
