// コマンド taskMultiTracker.showAssignees(contracts/assignee-matching.md)。閲覧のみで、通信しない。
import * as vscode from "vscode";
import { buildAssigneeIndex, listPeople } from "../core/assignee";
import type { AssigneeEntry, Member, Person } from "../core/assignee";
import { escapeQuickPickText } from "../core/quick-pick-text";
import type { CacheFile } from "../core/types";

export const SHOW_ASSIGNEES_COMMAND = "taskMultiTracker.showAssignees";

const SERVICE_NAMES = { backlog: "Backlog", github: "GitHub", gitlab: "GitLab" } as const;

export interface AssigneeSource {
  cache: CacheFile;
  members: readonly Member[];
}

/** 全案件の保存済みの課題から、課題の id で1件にして担当を集める(R-06) */
function entriesOf(cache: CacheFile): AssigneeEntry[] {
  const seen = new Set<string>();
  const entries: AssigneeEntry[] = [];
  for (const source of Object.values(cache.sources)) {
    for (const task of source.tasks) {
      if (seen.has(task.id)) continue;
      seen.add(task.id);
      entries.push({ assignee: task.assignee, service: task.service });
    }
  }
  return entries;
}

function itemOf(person: Person): vscode.QuickPickItem {
  return {
    label: escapeQuickPickText(person.displayName),
    description: person.auto ? "自動でまとめた組" : "",
    detail: escapeQuickPickText(
      person.spellings.map((s) => `${s.spelling}(${SERVICE_NAMES[s.service]})`).join("、"),
    ),
  };
}

export function registerShowAssigneesCommand(read: () => AssigneeSource): vscode.Disposable {
  return vscode.commands.registerCommand(SHOW_ASSIGNEES_COMMAND, async () => {
    const { cache, members } = read();
    const people = listPeople(buildAssigneeIndex(entriesOf(cache), members));
    if (people.length === 0) {
      void vscode.window.showInformationMessage("名寄せする担当者がいません");
      return;
    }
    await vscode.window.showQuickPick(people.map(itemOf), {
      title: "担当者の名寄せ",
      placeHolder: "自動でまとめた組を確かめます",
    });
  });
}
