// 全部取り直しの流れ(docs/全体構成.md「全部取り直す」)。VS Code に依存しないので、ユニットテストで確かめる。
// 更新と同じ流れで、前回の時刻を使わずに古い順に取る。取りきれなかった取得元は、続きの位置を控えに覚える。
import type { RefreshDeps, SourceOutcome } from "./refresh";
import { errorOf, failed, tokenFailure } from "./refresh";
import type { ResolvedSource } from "../config/settings";
import { describeSourceError } from "../core/errors";
import { mergeFull, NEVER_FETCHED } from "../core/merge";
import type { CacheFile, RefetchProgress, SourceCache } from "../core/types";

export type RefetchDeps = RefreshDeps;

export interface RefetchTarget {
  projectName: string;
  source: ResolvedSource;
}

export interface RefetchOutcome extends SourceOutcome {
  /** 通知に出す案件名。同じ取得元が複数の案件にあれば、最初の案件 */
  projectName: string;
}

export interface RefetchResult {
  cache: CacheFile;
  outcomes: RefetchOutcome[];
}

const AGAIN = "もう一度、全部取り直すを押してください";

/** 全案件の取得元を、1つずつ順に取り直す。同じ取得元は1回だけ。元の控えは書き換えず、新しい控えを返す */
export async function refetchSources(
  targets: readonly RefetchTarget[],
  cache: CacheFile,
  deps: RefetchDeps,
): Promise<RefetchResult> {
  const next: CacheFile = { version: 2, sources: { ...cache.sources } };
  const outcomes: RefetchOutcome[] = [];
  const done = new Set<string>();
  for (const { projectName, source } of targets) {
    if (done.has(source.key)) continue;
    done.add(source.key);
    const lookup = deps.lookupToken(source);
    const missing = tokenFailure(source, lookup);
    if (missing !== null || lookup.kind !== "token") {
      if (missing !== null) outcomes.push({ ...missing, projectName });
      continue;
    }
    const previous = next.sources[source.key];
    const progress = previous?.refetch ?? null;
    try {
      const result = await deps.fetchSource(source, lookup.token, {
        since: null,
        refetch: { resume: progress?.next ?? null, stream: progress?.stream ?? "issues" },
      });
      // 1回目を始めた時刻を使う。その後の更新が、取り直しの間に変わった課題を飛ばさないため
      const startedAt = progress?.startedAt ?? deps.now().toISOString();
      const merged = mergeFull(
        previous?.tasks ?? [],
        result.tasks,
        progress?.seenIds ?? [],
        result.complete,
      );
      if (result.complete || result.next === null) {
        next.sources[source.key] = {
          fetchedAt: startedAt,
          complete: true,
          tasks: merged.tasks,
          refetch: null,
        };
      } else {
        const refetch: RefetchProgress = {
          startedAt,
          next: result.next,
          stream: result.stream ?? "issues",
          seenIds: merged.seenIds,
        };
        const entry: SourceCache = {
          fetchedAt: previous?.fetchedAt ?? NEVER_FETCHED,
          complete: false,
          tasks: merged.tasks,
          refetch,
        };
        next.sources[source.key] = entry;
      }
      outcomes.push({
        sourceKey: source.key,
        sourceLabel: source.label,
        result: result.complete ? "updated" : "incomplete",
        projectName,
      });
    } catch (thrown) {
      outcomes.push({ ...failed(source, errorOf(source, thrown)), projectName });
    }
  }
  return { cache: next, outcomes };
}

/** 利用者へ出す通知の文。案件名、取得元の表示名、HTTP の状態の番号だけで作る(FR-014) */
export function notificationsForRefetch(outcomes: readonly RefetchOutcome[]): string[] {
  const notes: string[] = [];
  for (const outcome of outcomes) {
    if (outcome.result === "failed" && outcome.error !== undefined) {
      notes.push(`${outcome.projectName}: ${describeSourceError(outcome.error)}。${AGAIN}`);
    } else if (outcome.result === "incomplete") {
      notes.push(`${outcome.projectName}: ${outcome.sourceLabel}: まだあります。${AGAIN}`);
    }
  }
  return notes;
}
