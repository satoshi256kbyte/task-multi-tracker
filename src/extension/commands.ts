// コマンド taskMultiTracker.refresh(contracts/commands.md)。実行中なら受け付けない。
import * as vscode from "vscode";
import { fetchComments, fetchSource } from "../adapters";
import { lookupToken } from "../config/env";
import type { LoadedSettings, ResolvedSource } from "../config/settings";
import { destinationOf, needsConfirmation } from "../core/destinations";
import type { SourceError } from "../core/errors";
import type { CommentStatus, ViewScope } from "../core/messages";
import type { CacheFile } from "../core/types";
import { sourcesInScope } from "../core/view-state";
import type { SourceErrors } from "../core/view-state";
import { saveCache } from "../storage/cache";
import { confirmDestination, isConfirmed } from "./confirm";
import { notificationsForRefetch, refetchSources } from "./refetch";
import type { RefetchTarget } from "./refetch";
import { notificationsFor, RateLimitGate, refreshSources, usageLines } from "./refresh";
import type { RefreshDeps, RunLock } from "./refresh";
import type { RefreshStatus } from "./status-bar";

export const REFRESH_COMMAND = "taskMultiTracker.refresh";
export const REFETCH_ALL_COMMAND = "taskMultiTracker.refetchAll";

export interface RefreshContext {
  cacheFile: string;
  getSettings(): LoadedSettings;
  getCache(): CacheFile;
  setCache(cache: CacheFile): void;
  /** 取得元ごとの直近の失敗。メモリの中だけで持つ */
  errors: Map<string, SourceErrorEntry>;
  /** 取得元ごとの、コメントを取りきれていない印。メモリの中だけで持ち、控えに入れない(R-05) */
  comments: Map<string, CommentStatus>;
  /** 取得元ごとの、取りきれていない理由が残り 0 のときの待つ分。メモリの中だけで持つ(FR-006) */
  incompleteWaits: Map<string, number>;
  /** PR と MR の状態を読めなかった取得元。メモリの中だけで持ち、控えに入れない(設計 PR #41) */
  reviewFailed: Set<string>;
  /** 「送る」と答えた組を覚える(フォルダーごと) */
  state: vscode.Memento;
  lock: RunLock;
  status: RefreshStatus;
  log: vscode.OutputChannel;
  /** 開いているパネルを描き直す */
  onChanged(): void;
}

export type SourceErrorEntry = SourceErrors extends ReadonlyMap<string, infer V> ? V : never;

function keyOf(project: { key?: string }): { projectKey?: string } {
  return project.key === undefined ? {} : { projectKey: project.key };
}

/** 使った環境変数のトークンの値。出力チャネルの行を書く前に、*** に置き換えるために使う */
function secretsOf(
  settings: LoadedSettings,
  items: readonly { source: ResolvedSource; projectKey?: string }[],
): string[] {
  const values: string[] = [];
  for (const { source, projectKey } of items) {
    const lookup = lookupToken(source, settings.credentials, projectKey);
    if (lookup.kind === "token") values.push(lookup.token);
  }
  return values;
}

function errorEntry(error: SourceError): SourceErrorEntry {
  const entry: SourceErrorEntry = { kind: error.kind };
  if (error.status !== undefined) entry.status = error.status;
  if (error.envNames !== undefined) entry.envNames = error.envNames;
  if (error.waitMinutes !== undefined) entry.waitMinutes = error.waitMinutes;
  return entry;
}

/** 更新を始めた時点の設定で作る。返事を待つ間に設定が変わっても、その更新は同じ設定で進める(FR-014) */
function depsOf(ctx: RefreshContext, settings: LoadedSettings): RefreshDeps {
  return {
    fetchSource,
    fetchComments,
    lookupToken: (source, projectKey) => lookupToken(source, settings.credentials, projectKey),
    needsConfirmation: (source, lookup) =>
      needsConfirmation(source, lookup, settings) &&
      !(lookup.kind === "token" && isConfirmed(ctx.state, destinationOf(source, lookup))),
    confirmDestination: (destination) => confirmDestination(ctx.state, destination),
    now: () => new Date(),
  };
}

/** 見せている範囲の取得元だけを更新する。実行中の2回目は何もしない */
export async function runRefresh(
  ctx: RefreshContext,
  projectName: string,
  scope: ViewScope,
): Promise<void> {
  const settings = ctx.getSettings();
  const project = settings.projects.find((p) => p.name === projectName);
  if (project === undefined) return;
  const sources = sourcesInScope(project.sources, scope);

  const deps = depsOf(ctx, settings);
  const run = await ctx.lock.tryRun(async () => {
    ctx.status.show();
    ctx.onChanged();
    try {
      const result = await refreshSources(
        sources,
        ctx.getCache(),
        deps,
        new RateLimitGate(),
        project.key,
      );
      ctx.setCache(result.cache);
      for (const outcome of result.outcomes) {
        if (outcome.error === undefined) ctx.errors.delete(outcome.sourceKey);
        else ctx.errors.set(outcome.sourceKey, errorEntry(outcome.error));
        // 課題の取得が失敗した取得元は、コメントを読んでいないので、前の印のまま
        if (outcome.result !== "failed") {
          if (outcome.comments === undefined) ctx.comments.delete(outcome.sourceKey);
          else ctx.comments.set(outcome.sourceKey, outcome.comments);
          if (outcome.waitMinutes === undefined) ctx.incompleteWaits.delete(outcome.sourceKey);
          else ctx.incompleteWaits.set(outcome.sourceKey, outcome.waitMinutes);
          if (outcome.reviewFailed === true) ctx.reviewFailed.add(outcome.sourceKey);
          else ctx.reviewFailed.delete(outcome.sourceKey);
        }
      }
      const usedKeys = new Set(settings.projects.flatMap((p) => p.sources.map((s) => s.key)));
      await saveCache(ctx.cacheFile, result.cache, usedKeys);
      return result.outcomes;
    } finally {
      ctx.status.hide();
    }
  });
  ctx.onChanged();
  if (!run.ran) return;
  for (const line of usageLines(
    run.value,
    secretsOf(
      settings,
      sources.map((source) => ({ source, ...keyOf(project) })),
    ),
  ))
    ctx.log.appendLine(line);
  // 案件名、取得元の表示名、HTTP の状態の番号だけで作った文(FR-014)
  for (const note of notificationsFor(project.name, run.value)) {
    ctx.log.appendLine(note);
    void vscode.window.showWarningMessage(note);
  }
}

/** 全案件の全取得元を取り直す。確認は出さない。実行中なら何もしない(FR-004、FR-006、FR-017) */
export async function runRefetchAll(ctx: RefreshContext): Promise<void> {
  const settings = ctx.getSettings();
  const targets: RefetchTarget[] = settings.projects.flatMap((project) =>
    project.sources.map((source) => ({
      projectName: project.name,
      source,
      ...keyOf(project),
    })),
  );
  const deps = depsOf(ctx, settings);
  const run = await ctx.lock.tryRun(async () => {
    ctx.status.show();
    ctx.onChanged();
    try {
      const result = await refetchSources(targets, ctx.getCache(), deps, new RateLimitGate());
      ctx.setCache(result.cache);
      for (const outcome of result.outcomes) {
        if (outcome.error === undefined) ctx.errors.delete(outcome.sourceKey);
        else ctx.errors.set(outcome.sourceKey, errorEntry(outcome.error));
        // 課題の取得が失敗した取得元は、コメントを読んでいないので、前の印のまま
        if (outcome.result !== "failed") {
          if (outcome.comments === undefined) ctx.comments.delete(outcome.sourceKey);
          else ctx.comments.set(outcome.sourceKey, outcome.comments);
          if (outcome.waitMinutes === undefined) ctx.incompleteWaits.delete(outcome.sourceKey);
          else ctx.incompleteWaits.set(outcome.sourceKey, outcome.waitMinutes);
          if (outcome.reviewFailed === true) ctx.reviewFailed.add(outcome.sourceKey);
          else ctx.reviewFailed.delete(outcome.sourceKey);
        }
      }
      const usedKeys = new Set(targets.map((t) => t.source.key));
      await saveCache(ctx.cacheFile, result.cache, usedKeys);
      return result.outcomes;
    } finally {
      ctx.status.hide();
    }
  });
  ctx.onChanged();
  if (!run.ran) return;
  for (const line of usageLines(run.value, secretsOf(settings, targets))) ctx.log.appendLine(line);
  // 案件名、取得元の表示名、HTTP の状態の番号だけで作った文(FR-014)
  for (const note of notificationsForRefetch(run.value)) {
    ctx.log.appendLine(note);
    void vscode.window.showWarningMessage(note);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** 案件の行のボタンは TreeView の行そのものを渡してくる。案件の行だけを受け付ける */
export function projectNameOf(arg: unknown): string | null {
  if (!isRecord(arg) || arg["kind"] !== "project") return null;
  const project = arg["project"];
  return isRecord(project) && typeof project["name"] === "string" ? project["name"] : null;
}

function isScope(value: unknown): value is ViewScope {
  if (!isRecord(value)) return false;
  switch (value["kind"]) {
    case "project":
      return true;
    case "service":
      return (
        value["service"] === "backlog" ||
        value["service"] === "github" ||
        value["service"] === "gitlab"
      );
    case "source":
      return typeof value["sourceKey"] === "string";
    default:
      return false;
  }
}

export function registerRefreshCommand(ctx: RefreshContext): vscode.Disposable {
  return vscode.commands.registerCommand(REFRESH_COMMAND, async (arg: unknown, scope?: unknown) => {
    const name = typeof arg === "string" ? arg : projectNameOf(arg);
    if (name === null) return;
    await runRefresh(ctx, name, isScope(scope) ? scope : { kind: "project" });
  });
}

export function registerRefetchAllCommand(ctx: RefreshContext): vscode.Disposable {
  return vscode.commands.registerCommand(REFETCH_ALL_COMMAND, async () => {
    await runRefetchAll(ctx);
  });
}
