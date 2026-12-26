// 更新の流れ(docs/全体構成.md「更新」)。VS Code に依存しないので、ユニットテストで確かめる。
// 取得元を1つずつ順に呼び、結果を控えに反映する。失敗の文は種類から作り、URL と例外の文は持たない。
import { CallMeter } from "../adapters/http";
import type {
  CommentResult,
  CsvFetchResult,
  FetchOptions,
  FetchResult,
  ReviewResult,
} from "../adapters/types";
import type { TokenLookup } from "../config/env";
import type { ResolvedSource } from "../config/settings";
import {
  declinedNote,
  destinationKey,
  destinationOf,
  isDisplayable,
  type Destination,
} from "../core/destinations";
import {
  createSourceError,
  describeSkippedRows,
  describeSourceError,
  SourceFailure,
  type SourceError,
} from "../core/errors";
import {
  addCommentRefs,
  applyReviews,
  fetchedAtOf,
  forgetReviews,
  mergeDiff,
  NEVER_FETCHED,
} from "../core/merge";
import type { CommentStatus } from "../core/messages";
import type { CacheFile, CallUsage, SourceCache, Task } from "../core/types";
import { formatCsvUsageLine, formatUsageLine, maskSecrets } from "../core/usage-line";

export interface RefreshDeps {
  fetchSource(source: ResolvedSource, token: string, options: FetchOptions): Promise<FetchResult>;
  /** 取得元のコメントをまとめて読み、参照だけを返す。文は返さない(FR-008) */
  fetchComments(
    source: ResolvedSource,
    token: string,
    since: string | null,
    meter?: CallMeter,
  ): Promise<CommentResult>;
  lookupToken(source: ResolvedSource, projectKey?: string): TokenLookup;
  /** 送る前の確かめが要るか。「送る」と答えて覚えた組は要らない(FR-012、FR-013) */
  needsConfirmation(source: ResolvedSource, lookup: TokenLookup): boolean;
  /** 確かめを出す。「送る」なら true(覚えるのもここ)。「送らない」と閉じるは false(FR-014) */
  confirmDestination(destination: Destination, labels: readonly string[]): Promise<boolean>;
  now(): Date;
}

export interface SourceOutcome {
  sourceKey: string;
  sourceLabel: string;
  result: "updated" | "incomplete" | "failed";
  error?: SourceError;
  /** 残り 0 で取りきれなかったときの、待つ分(1〜1,440)。読めたときだけ(FR-006) */
  waitMinutes?: number;
  /** コメントを取りきれなかったとき。課題の結果とは別に持つ(FR-006、FR-007) */
  comments?: CommentStatus;
  /** PR と MR の状態を読めなかった(または上限で読めないものがある)とき。課題の結果とは別に持つ(FR-012) */
  reviewFailed?: boolean;
  /** 確かめで送らなかったときの組。通知を組ごとにまとめるため(FR-014) */
  declined?: Destination;
  /** 呼び出しの数。失敗した取得元でも、数えた分を持つ(FR-008) */
  usage: CallUsage;
  /** CSV の取得元で、読めた課題の数。呼び出し数の行は、これがあれば CSV の行になる(FR-016) */
  csvCount?: number;
  /** CSV の取得元か。読めなかったときは、呼び出し数の行を出さない(FR-016) */
  csv?: true;
  /** CSV で検査に通らず飛ばした行の数。あれば通知に出す(FR-009) */
  skippedRows?: number;
}

export function emptyUsage(): CallUsage {
  return { total: 0, byKind: { issues: 0, reviews: 0, comments: 0 }, remaining: null };
}

/** 取得元ごとに1行。同じ取得元の呼び出しは合計する。トークンの値は *** に置き換える(FR-006、FR-008) */
export function usageLines(
  outcomes: readonly SourceOutcome[],
  secrets: readonly string[],
): string[] {
  const sums = new Map<string, { label: string; usage: CallUsage }>();
  const csvLines = new Map<string, string>();
  for (const { sourceKey, sourceLabel, usage, csvCount, csv } of outcomes) {
    if (csvCount !== undefined) {
      csvLines.set(sourceKey, formatCsvUsageLine(sourceLabel, csvCount));
      continue;
    }
    if (csv === true) continue;
    const sum = sums.get(sourceKey);
    if (sum === undefined) {
      sums.set(sourceKey, { label: sourceLabel, usage: { ...usage, byKind: { ...usage.byKind } } });
      continue;
    }
    sum.usage.total += usage.total;
    sum.usage.byKind.issues += usage.byKind.issues;
    sum.usage.byKind.reviews += usage.byKind.reviews;
    sum.usage.byKind.comments += usage.byKind.comments;
    sum.usage.remaining = usage.remaining ?? sum.usage.remaining;
  }
  return [
    ...csvLines.values(),
    ...[...sums.values()].map(({ label, usage }) =>
      maskSecrets(formatUsageLine(label, usage), secrets),
    ),
  ];
}

/** 状態の読み取りの結果を、控えのタスクの `review` に反映する。結果がなければ(Backlog)、開いている PR/MR はない(FR-016) */
export function withReviews(tasks: Task[], reviews: ReviewResult | undefined): Task[] {
  return applyReviews(
    tasks,
    reviews?.states ?? null,
    reviews?.keepMissing === true,
    reviews?.forget,
  );
}

/** 課題の取得が成功した取得元のコメントを読み、控えの項目に反映する。失敗しても課題は残し、位置は進めない */
export async function applyComments(
  entry: SourceCache,
  read: () => Promise<CommentResult>,
  reset = false,
  meter?: CallMeter,
): Promise<{ entry: SourceCache; comments?: CommentStatus }> {
  // 残りが 0 なら読まない。課題を取りきれていれば rateLimited、あとのページが残るなら画面の「取りきれていない」だけ(FR-004)
  if (meter?.exhausted === true) {
    return entry.complete ? { entry, comments: "rateLimited" } : { entry };
  }
  let result: CommentResult;
  try {
    result = await read();
  } catch (thrown) {
    // 失敗の種類も文も持たない。課題の結果はそのまま、位置は前のまま(R-05)。上限は failed と区別する
    const limited = thrown instanceof SourceFailure && thrown.error.kind === "rateLimit";
    return { entry, comments: limited ? "rateLimited" : "failed" };
  }
  const tasks = reset ? entry.tasks.map((t) => ({ ...t, commentRefs: [] })) : entry.tasks;
  const next: SourceCache = {
    ...entry,
    tasks: addCommentRefs(tasks, result.refs),
    commentsSince: result.next,
  };
  return result.status === "partial" ? { entry: next, comments: "partial" } : { entry: next };
}

/**
 * 同じ更新(または全部取り直し)の中で、上限に当たった取得元を覚える。メモリだけで、次の更新では空から始める。
 * 2回目以降の同じ取得元は、通信せずに登録した失敗を返す(FR-011)。待つ時間が残っていても、更新を押せば呼ぶ(FR-007)
 */
export class RateLimitGate {
  private readonly errors = new Map<string, SourceError>();

  get(key: string): SourceError | undefined {
    return this.errors.get(key);
  }

  /** 上限の失敗だけを登録する。登録済みの値は変えない */
  register(key: string, error: SourceError): void {
    if (error.kind === "rateLimit" && !this.errors.has(key)) this.errors.set(key, error);
  }
}

export interface RefreshResult {
  cache: CacheFile;
  outcomes: SourceOutcome[];
}

export function failed(
  source: ResolvedSource,
  error: SourceError,
  usage: CallUsage = emptyUsage(),
): SourceOutcome {
  return { sourceKey: source.key, sourceLabel: source.label, result: "failed", error, usage };
}

/** 失敗は種類だけを取り出す。通信の例外の文には URL やトークンが入りうるので、持ち出さない(R-02) */
export function errorOf(source: ResolvedSource, thrown: unknown): SourceError {
  return thrown instanceof SourceFailure ? thrown.error : createSourceError("http", source.label);
}

export function tokenFailure(source: ResolvedSource, lookup: TokenLookup): SourceOutcome | null {
  switch (lookup.kind) {
    case "token":
      return null;
    case "missing":
      return failed(
        source,
        createSourceError("missingToken", source.label, undefined, lookup.envNames),
      );
    case "noRule":
      return failed(source, createSourceError("missingCredentials", source.label));
  }
}

/** 更新(全部取り直し)ごとの、組から答えへの写し。メモリだけで、次の更新では空から始める(R-08) */
export type DestinationAnswers = Map<string, boolean>;

/**
 * トークンを送る前の確かめ。送ってよければ null、送らないなら組を返す。
 * 同じ組は、1回の更新の中で1回だけ聞く。「送らない」も聞き直さない。253文字を超えるホストは聞かずに送らない。
 */
export async function confirmBeforeSend(
  source: ResolvedSource,
  lookup: TokenLookup,
  deps: Pick<RefreshDeps, "needsConfirmation" | "confirmDestination">,
  answers: DestinationAnswers,
): Promise<Destination | null> {
  if (lookup.kind !== "token" || !deps.needsConfirmation(source, lookup)) return null;
  const destination = destinationOf(source, lookup);
  if (!isDisplayable(destination)) return destination;
  const key = destinationKey(destination);
  let answer = answers.get(key);
  if (answer === undefined) {
    answer = await deps.confirmDestination(destination, [source.label]);
    answers.set(key, answer);
  }
  return answer ? null : destination;
}

export function declinedOutcome(source: ResolvedSource, destination: Destination): SourceOutcome {
  return { ...failed(source, createSourceError("declined", source.label)), declined: destination };
}

/** 取れた結果を、その取得元の控えの項目に反映する(data-model.md の表) */
function applyResult(
  previous: SourceCache | undefined,
  result: FetchResult,
  startedAt: string,
): SourceCache {
  const tasks = withReviews(mergeDiff(previous?.tasks ?? [], result.tasks), result.reviews);
  const refetch = previous?.refetch ?? null;
  const commentsSince = previous?.commentsSince ?? null;
  if (result.complete) {
    return { fetchedAt: startedAt, complete: true, tasks, commentsSince, refetch };
  }
  // 取りきれなかった更新では時刻を進めない。進めると、取れなかった古い側の変更を次回が飛ばす
  return {
    fetchedAt: previous?.fetchedAt ?? NEVER_FETCHED,
    complete: false,
    tasks,
    commentsSince,
    refetch,
  };
}

/** 取得元ごと取れなかったとき、課題と時刻は前のまま、開いている PR/MR の札だけを「不明」にする */
export function forgetSourceReviews(cache: CacheFile, key: string): void {
  const entry = cache.sources[key];
  if (entry !== undefined) cache.sources[key] = forgetReviews(entry);
}

/**
 * csv を書いた取得元を読む。トークンの確認、送り先の確認、通信の層、コメントのまとめ読みを通らない(FR-001〜FR-003)。
 * ファイルの中身に丸ごと置き換え、`fetchedAt` はファイルの更新時刻にする。更新と全部取り直しで同じ
 */
export async function readCsvSource(
  source: ResolvedSource,
  previous: SourceCache | undefined,
  deps: Pick<RefreshDeps, "fetchSource">,
): Promise<{ entry: SourceCache; outcome: SourceOutcome } | { outcome: SourceOutcome }> {
  try {
    const result = (await deps.fetchSource(source, "", { since: null })) as CsvFetchResult;
    const entry: SourceCache = {
      fetchedAt: result.modifiedAt,
      complete: true,
      tasks: result.tasks,
      commentsSince: previous?.commentsSince ?? null,
      refetch: null,
    };
    return {
      entry,
      outcome: {
        sourceKey: source.key,
        sourceLabel: source.label,
        result: "updated",
        usage: emptyUsage(),
        csvCount: result.fileCount,
        csv: true,
        ...(result.skipped > 0 ? { skippedRows: result.skipped } : {}),
      },
    };
  } catch (thrown) {
    return { outcome: { ...failed(source, errorOf(source, thrown)), csv: true } };
  }
}

/** 渡された取得元だけを、1つずつ順に更新する。元の控えは書き換えず、新しい控えを返す */
export async function refreshSources(
  sources: readonly ResolvedSource[],
  cache: CacheFile,
  deps: RefreshDeps,
  gate: RateLimitGate = new RateLimitGate(),
  projectKey?: string,
): Promise<RefreshResult> {
  const next: CacheFile = { version: 5, sources: { ...cache.sources } };
  const outcomes: SourceOutcome[] = [];
  const answers: DestinationAnswers = new Map();
  for (const source of sources) {
    if (source.csv !== undefined) {
      const read = await readCsvSource(source, next.sources[source.key], deps);
      if ("entry" in read) next.sources[source.key] = read.entry;
      outcomes.push(read.outcome);
      continue;
    }
    const lookup = deps.lookupToken(source, projectKey);
    const missing = tokenFailure(source, lookup);
    if (missing !== null || lookup.kind !== "token") {
      if (missing !== null) outcomes.push(missing);
      forgetSourceReviews(next, source.key);
      continue;
    }
    const blocked = gate.get(source.key);
    if (blocked !== undefined) {
      outcomes.push(failed(source, blocked));
      forgetSourceReviews(next, source.key);
      continue;
    }
    const declined = await confirmBeforeSend(source, lookup, deps, answers);
    if (declined !== null) {
      outcomes.push(declinedOutcome(source, declined));
      forgetSourceReviews(next, source.key);
      continue;
    }
    const startedAt = deps.now().toISOString();
    const previous = next.sources[source.key];
    const meter = new CallMeter();
    try {
      const result = await deps.fetchSource(source, lookup.token, {
        since: fetchedAtOf(previous),
        meter,
      });
      const applied = applyResult(previous, result, startedAt);
      // 課題が成功した取得元だけ、コメントを読む(FR-003)
      const withComments = await applyComments(
        applied,
        () => deps.fetchComments(source, lookup.token, applied.commentsSince, meter),
        false,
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
        ...(withComments.comments === undefined ? {} : { comments: withComments.comments }),
        ...(result.reviews?.failed === true ? { reviewFailed: true } : {}),
        usage: meter.usage(),
      });
    } catch (thrown) {
      const error = errorOf(source, thrown);
      gate.register(source.key, error);
      outcomes.push(failed(source, error, meter.usage()));
      forgetSourceReviews(next, source.key);
    }
  }
  return { cache: next, outcomes };
}

/** 送らなかった取得元の通知。同じ組は取得元の名前をまとめて1回だけ(FR-014) */
export function declinedNotes(
  outcomes: readonly (SourceOutcome & { projectName: string })[],
): string[] {
  const groups = new Map<string, { projectName: string; d: Destination; labels: string[] }>();
  for (const outcome of outcomes) {
    if (outcome.declined === undefined) continue;
    const key = destinationKey(outcome.declined);
    const group = groups.get(key);
    if (group === undefined) {
      groups.set(key, {
        projectName: outcome.projectName,
        d: outcome.declined,
        labels: [outcome.sourceLabel],
      });
    } else if (!group.labels.includes(outcome.sourceLabel)) {
      group.labels.push(outcome.sourceLabel);
    }
  }
  return [...groups.values()].map((g) => declinedNote(g.projectName, g.d, g.labels));
}

/** 利用者へ出す通知の文。案件名、取得元の表示名、HTTP の状態の番号だけで作る(FR-014) */
export function notificationsFor(
  projectName: string,
  outcomes: readonly SourceOutcome[],
): string[] {
  const notes = declinedNotes(outcomes.map((outcome) => ({ ...outcome, projectName })));
  for (const outcome of outcomes) {
    if (outcome.declined !== undefined) continue;
    if (outcome.skippedRows !== undefined) {
      notes.push(
        `${projectName}: ${describeSkippedRows(outcome.sourceLabel, outcome.skippedRows)}`,
      );
    } else if (outcome.result === "failed" && outcome.error !== undefined) {
      notes.push(`${projectName}: ${describeSourceError(outcome.error)}`);
    } else if (outcome.result === "incomplete") {
      const advice =
        outcome.waitMinutes === undefined
          ? "全部取り直すを押すと、最後まで取れます"
          : `あと ${String(outcome.waitMinutes)} 分ほど待って更新を押すか、全部取り直すを押してください`;
      notes.push(
        `${projectName}: ${outcome.sourceLabel}: 取りきれていません。まだ変わった課題が残っています。${advice}`,
      );
    }
  }
  return notes;
}

/** 更新と全部取り直しで共有する「実行中」の印。実行中の2回目は受け付けない(FR-004、R-04) */
export class RunLock {
  private active = false;

  get running(): boolean {
    return this.active;
  }

  async tryRun<T>(task: () => Promise<T>): Promise<{ ran: true; value: T } | { ran: false }> {
    if (this.active) return { ran: false };
    this.active = true;
    try {
      return { ran: true, value: await task() };
    } finally {
      this.active = false;
    }
  }
}
