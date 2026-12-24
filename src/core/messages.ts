// Webview とのメッセージの型。ここだけに書き、拡張機能と Webview の両方が使う(contracts/webview-messages.md)。
import type { SourceErrorKind } from "./errors";
import type { Link } from "./links";
import type { Service, Task } from "./types";

export type ViewScope =
  | { kind: "project" }
  | { kind: "service"; service: Service }
  | { kind: "source"; sourceKey: string };

/** Webview へ送るタスク。url、元の担当の表記、参照(refs、commentRefs)、review は含めない(review は 005 で足す)(FR-009、research R-05) */
export type TaskView = Omit<Task, "url" | "assignee" | "refs" | "commentRefs" | "review"> & {
  sourceKey: string;
  sourceLabel: string;
  /** 名寄せ後の担当者名。担当なしは null */
  assigneeName: string | null;
  /** 自動でまとめた組だけ。元の表記とサービス */
  assigneeTip: string | null;
};

/** コメントを取りきれなかった印。メモリの中だけで持ち、控えには入れない(research R-05) */
export type CommentStatus = "partial" | "failed";

export interface SourceStatus {
  sourceKey: string;
  sourceLabel: string;
  service: Service;
  /** 一度も取っていなければ null */
  fetchedAt: string | null;
  /** 失敗の種類と HTTP の状態の番号だけ。URL と例外の文は持たない(FR-014) */
  error: { kind: SourceErrorKind; status?: number; envName?: string } | null;
  /** ページの上限に届いて取りきれていない(FR-016)。未設定は取りきれている */
  incomplete?: boolean;
  /** コメントを取りきれていない(FR-006、FR-007)。未設定は取りきれている */
  comments?: CommentStatus;
}

export interface StateMessage {
  type: "state";
  projectName: string;
  scope: ViewScope;
  tasks: TaskView[];
  sources: SourceStatus[];
  /** 課題と PR、MR のつながり。絞る前の全部。参照(refs、commentRefs)は送らない(FR-017) */
  links: Link[];
  refreshing: boolean;
  /** 案件の一覧から開いた回数。開き直すたびに増え、画面はサービスの印などの見せ方を作り直す */
  openSeq?: number;
}

export type ExtensionToWebview = StateMessage;

export type WebviewToExtension =
  { type: "ready" } | { type: "refresh" } | { type: "openTask"; id: string };

/** Webview から受け取った値は信用しない。知っている形だけ通し、知らないものは null(捨てる) */
export function parseWebviewMessage(value: unknown): WebviewToExtension | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  switch (record["type"]) {
    case "ready":
      return { type: "ready" };
    case "refresh":
      return { type: "refresh" };
    case "openTask": {
      const id = record["id"];
      return typeof id === "string" ? { type: "openTask", id } : null;
    }
    default:
      return null;
  }
}
