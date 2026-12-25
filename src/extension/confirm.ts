// 新しい送り先の確かめのダイアログと、「送る」の組の記憶(FR-013、FR-014、research R-09)。
// 覚えるのは `<host>|<envName>` の文字列だけで、トークン、URL、パスは持たない。
import * as vscode from "vscode";
import { confirmText, destinationKey } from "../core/destinations";
import type { Destination } from "../core/destinations";

const STATE_KEY = "taskMultiTracker.confirmedDestinations";
const SEND = "送る";
const DECLINE = "送らない";

function remembered(state: vscode.Memento): readonly string[] {
  const value = state.get<unknown>(STATE_KEY);
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

export function isConfirmed(state: vscode.Memento, destination: Destination): boolean {
  return remembered(state).includes(destinationKey(destination));
}

/** 「送る」のときだけ true を返して覚える。「送らない」と閉じるは false */
export async function confirmDestination(
  state: vscode.Memento,
  destination: Destination,
): Promise<boolean> {
  const answer = await vscode.window.showWarningMessage(
    confirmText(destination),
    { modal: true },
    SEND,
    DECLINE,
  );
  if (answer !== SEND) return false;
  await state.update(STATE_KEY, [...remembered(state), destinationKey(destination)]);
  return true;
}
