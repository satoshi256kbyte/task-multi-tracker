// 失敗は種類で持ち、画面の文は種類から作る。URL と通信の例外の文は持たない(FR-014、FR-015、research R-02)。

export type SourceErrorKind =
  | "auth"
  | "notFound"
  | "rateLimit"
  | "http"
  | "network"
  | "timeout"
  | "redirect"
  | "forbiddenUrl"
  | "invalidResponse"
  | "missingToken"
  | "missingCredentials"
  | "declined"
  | "csvUnreadable"
  | "csvShape";

export interface SourceError {
  kind: SourceErrorKind;
  /** 取得元の表示名(URL ではない) */
  sourceLabel: string;
  /** HTTP の状態の番号 */
  status?: number;
  /** 探した環境変数の名前の並び。値ではなく名前だけ(FR-015) */
  envNames?: string[];
  /** 待つ時間(分、1〜1,440 の整数)。伝えないときは付けない(FR-005) */
  waitMinutes?: number;
}

export function createSourceError(
  kind: SourceErrorKind,
  sourceLabel: string,
  status?: number,
  envNames?: string[],
  waitMinutes?: number,
): SourceError {
  const error: SourceError = { kind, sourceLabel };
  if (status !== undefined) error.status = status;
  if (envNames !== undefined) error.envNames = envNames;
  if (waitMinutes !== undefined) error.waitMinutes = waitMinutes;
  return error;
}

function statusText(status: number | undefined): string {
  return status === undefined ? "" : `(HTTP ${String(status)})`;
}

const reasons: Record<SourceErrorKind, string> = {
  auth: "トークンが使えません。期限切れか、権限が足りません",
  notFound: "取得元が見つかりません",
  rateLimit: "呼び出しの上限に届きました。時間をおいてもう一度押してください",
  http: "取得に失敗しました",
  network: "通信に失敗しました",
  timeout: "時間内に返事がありませんでした",
  redirect: "別の場所への移動を拒否しました",
  forbiddenUrl: "設定した取得元と違う通信先を拒否しました",
  invalidResponse: "返事の形が想定と違います",
  missingToken: "トークンの環境変数が設定されていません",
  missingCredentials: "トークンの設定(credentials)が足りません",
  declined: "トークンの送り先を確かめて、送らないとしたため、取得していません",
  csvUnreadable: "CSV を読めません",
  csvShape: "CSV の形が違います",
};

export function describeSourceError(error: SourceError): string {
  const env = error.envNames === undefined ? "" : `(${error.envNames.join(" と ")})`;
  const reason =
    error.kind === "rateLimit" && error.waitMinutes !== undefined
      ? `呼び出しの上限に届きました。あと ${String(error.waitMinutes)} 分ほど待ってからもう一度押してください`
      : reasons[error.kind];
  return `${error.sourceLabel}: ${reason}${env}${statusText(error.status)}`;
}

/** CSV の行を飛ばしたときの1行。取得元の名前と数だけで作る(FR-012) */
export function describeSkippedRows(sourceLabel: string, skipped: number): string {
  return `${sourceLabel}: CSV の ${String(skipped)} 行を飛ばしました`;
}

/** 取得の途中で投げる例外。文は種類だけで、URL も通信の例外の文も持たない */
export class SourceFailure extends Error {
  readonly error: SourceError;

  constructor(error: SourceError) {
    super(error.kind);
    this.name = "SourceFailure";
    this.error = error;
  }
}
