// 全部取り直しの流れ(docs/全体構成.md「全部取り直す」)。VS Code に依存しないので、ユニットテストで確かめる。
// 更新と同じ流れで、前回の時刻を使わずに古い順に取る。取りきれなかった取得元は、続きの位置を控えに覚える。
import { CallMeter } from "../adapters/http";
import type { DestinationAnswers, RefreshDeps, SourceOutcome } from "./refresh";
import {
  applyComments,
  confirmBeforeSend,
  declinedNotes,
  declinedOutcome,
  RateLimitGate,
  readCsvSource,
  errorOf,
  failed,
  forgetSourceReviews,
  tokenFailure,
  withReviews,
} from "./refresh";
import type { ResolvedSource } from "../config/settings";
import { createSourceError, describeSkippedRows, describeSourceError } from "../core/errors";
import { mergeFull, NEVER_FETCHED } from "../core/merge";
import type { CacheFile, RefetchProgress, SourceCache } from "../core/types";

export type RefetchDeps = RefreshDeps;

export interface RefetchTarget {
  projectName: string;
  source: ResolvedSource;
  /** 案件のキー。なければ付けない */
  projectKey?: string;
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
  gate: RateLimitGate = new RateLimitGate(),
): Promise<RefetchResult> {
  const next: CacheFile = { version: 5, sources: { ...cache.sources } };
  const outcomes: RefetchOutcome[] = [];
  const done = new Set<string>();
  const answers: DestinationAnswers = new Map();
  for (const { projectName, source, projectKey } of targets) {
    if (done.has(source.key)) continue;
    done.add(source.key);
    if (source.csv !== undefined) {
      const read = await readCsvSource(source, next.sources[source.key], deps);
      if ("entry" in read) next.sources[source.key] = read.entry;
      outcomes.push({ ...read.outcome, projectName });
      continue;
    }
    const lookup = deps.lookupToken(source, projectKey);
    const missing = tokenFailure(source, lookup);
    if (missing !== null || lookup.kind !== "token") {
      if (missing !== null) outcomes.push({ ...missing, projectName });
      forgetSourceReviews(next, source.key);
      continue;
    }
    const blocked = gate.get(source.key);
    if (blocked !== undefined) {
      outcomes.push({ ...failed(source, blocked), projectName });
      forgetSourceReviews(next, source.key);
      continue;
    }
    const declined = await confirmBeforeSend(source, lookup, deps, answers);
    if (declined !== null) {
      outcomes.push({ ...declinedOutcome(source, declined), projectName });
      forgetSourceReviews(next, source.key);
      continue;
    }
    const previous = next.sources[source.key];
    const progress = previous?.refetch ?? null;
    const meter = new CallMeter();
    try {
      const result = await deps.fetchSource(source, lookup.token, {
        since: null,
        meter,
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
      const tasks = withReviews(merged.tasks, result.reviews);
      let entry: SourceCache;
      if (result.complete || result.next === null) {
        entry = {
          fetchedAt: startedAt,
          complete: true,
          tasks,
          commentsSince: previous?.commentsSince ?? null,
          refetch: null,
        };
      } else {
        const refetch: RefetchProgress = {
          startedAt,
          next: result.next,
          stream: result.stream ?? "issues",
          seenIds: merged.seenIds,
        };
        entry = {
          fetchedAt: previous?.fetchedAt ?? NEVER_FETCHED,
          complete: false,
          tasks,
          commentsSince: previous?.commentsSince ?? null,
          refetch,
        };
      }
      // 1回目は、コメントを最初から読み、成功したときだけ空に戻して置き換える。2回目以降は続きから足す(FR-005)
      const first = progress === null;
      const withComments = await applyComments(
        entry,
        () => deps.fetchComments(source, lookup.token, first ? null : entry.commentsSince, meter),
        first,
        meter,
      );
      next.sources[source.key] = withComments.entry;
      const waitMinutes = meter.waitMinutes() ?? undefined;
      if (meter.exhausted) {
        gate.register(
          source.key,
          createSourceError("rateLimit", source.label, undefined, undefined, waitMinutes),
        );
      }
      outcomes.push({
        sourceKey: source.key,
        sourceLabel: source.label,
        result: result.complete ? "updated" : "incomplete",
        ...(!result.complete && waitMinutes !== undefined ? { waitMinutes } : {}),
        projectName,
        ...(withComments.comments === undefined ? {} : { comments: withComments.comments }),
        ...(result.reviews?.failed === true ? { reviewFailed: true } : {}),
        usage: meter.usage(),
      });
    } catch (thrown) {
      const error = errorOf(source, thrown);
      gate.register(source.key, error);
      outcomes.push({ ...failed(source, error, meter.usage()), projectName });
      forgetSourceReviews(next, source.key);
    }
  }
  return { cache: next, outcomes };
}

/** 利用者へ出す通知の文。案件名、取得元の表示名、HTTP の状態の番号だけで作る(FR-014) */
export function notificationsForRefetch(outcomes: readonly RefetchOutcome[]): string[] {
  const notes = declinedNotes(outcomes);
  for (const outcome of outcomes) {
    if (outcome.declined !== undefined) continue;
    if (outcome.skippedRows !== undefined) {
      notes.push(
        `${outcome.projectName}: ${describeSkippedRows(outcome.sourceLabel, outcome.skippedRows)}`,
      );
    } else if (outcome.result === "failed" && outcome.error !== undefined) {
      // CSV は取り直しても同じファイルを読むので、取り直しの案内は付けない
      const advice = outcome.csv === true ? "" : `。${AGAIN}`;
      notes.push(`${outcome.projectName}: ${describeSourceError(outcome.error)}${advice}`);
    } else if (outcome.result === "incomplete") {
      notes.push(`${outcome.projectName}: ${outcome.sourceLabel}: まだあります。${AGAIN}`);
    }
  }
  return notes;
}
