// 出力チャネルの呼び出し数の行(FR-008、contracts/rate-limit.md)。ラベルのトークンの置き換えは呼ぶ側で行う。
import type { CallUsage } from "./types";

function withSeparators(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+$)/g, ",");
}

export function formatUsageLine(label: string, usage: CallUsage): string {
  const { issues, reviews, comments } = usage.byKind;
  const base = `${label}: 呼び出し ${String(usage.total)} 回(課題 ${String(issues)}、状態 ${String(reviews)}、コメント ${String(comments)})`;
  const remaining: unknown = usage.remaining;
  const readable =
    typeof remaining === "number" && Number.isSafeInteger(remaining) && remaining >= 0;
  return readable ? `${base}、残り ${withSeparators(remaining)}` : base;
}

/** CSV の取得元の行。ファイルの場所は入れない(FR-016) */
export function formatCsvUsageLine(label: string, count: number): string {
  return `${label}: CSV を読みました(${String(count)} 件)`;
}

/** 行に入ったトークンの値を *** に置き換える。空の値は無視する */
export function maskSecrets(text: string, secrets: readonly string[]): string {
  return secrets.reduce(
    (masked, secret) => (secret === "" ? masked : masked.split(secret).join("***")),
    text,
  );
}
