// 案件、サービス、取得元の TreeView(docs/画面構成.md)。取得元が0件の案件は、設定の検査で外れていて、ここには来ない。
import * as vscode from "vscode";
import type { ViewScope } from "../core/messages";
import type { Service } from "../core/types";
import type { Project, ResolvedSource } from "../config/settings";

const SERVICE_ORDER: readonly Service[] = ["backlog", "github", "gitlab"];
const SERVICE_NAMES: Record<Service, string> = {
  backlog: "Backlog",
  github: "GitHub",
  gitlab: "GitLab",
};

export const OPEN_COMMAND = "taskMultiTracker.open";

type Node =
  | { kind: "project"; project: Project }
  | { kind: "service"; project: Project; service: Service }
  | { kind: "source"; project: Project; source: ResolvedSource };

export class ProjectTree implements vscode.TreeDataProvider<Node> {
  private projects: readonly Project[] = [];
  private readonly changed = new vscode.EventEmitter<undefined>();
  readonly onDidChangeTreeData = this.changed.event;

  /** 設定が変わったら、作り直す */
  setProjects(projects: readonly Project[]): void {
    this.projects = projects;
    this.changed.fire(undefined);
  }

  getChildren(node?: Node): Node[] {
    if (node === undefined) {
      return this.projects.map((project) => ({ kind: "project", project }));
    }
    if (node.kind === "project") {
      return SERVICE_ORDER.filter((service) =>
        node.project.sources.some((s) => s.service === service),
      ).map((service) => ({ kind: "service", project: node.project, service }));
    }
    if (node.kind === "service") {
      return node.project.sources
        .filter((s) => s.service === node.service)
        .map((source) => ({ kind: "source", project: node.project, source }));
    }
    return [];
  }

  getTreeItem(node: Node): vscode.TreeItem {
    switch (node.kind) {
      case "project":
        return this.item(
          node.project.name,
          `project:${node.project.name}`,
          { kind: "project" },
          node.project.name,
          vscode.TreeItemCollapsibleState.Collapsed,
        );
      case "service":
        return this.item(
          SERVICE_NAMES[node.service],
          `service:${node.project.name}:${node.service}`,
          { kind: "service", service: node.service },
          node.project.name,
          vscode.TreeItemCollapsibleState.Expanded,
        );
      case "source": {
        const item = this.item(
          node.source.label,
          `source:${node.project.name}:${node.source.key}`,
          { kind: "source", sourceKey: node.source.key },
          node.project.name,
          vscode.TreeItemCollapsibleState.None,
        );
        item.tooltip = node.source.url;
        return item;
      }
    }
  }

  private item(
    label: string,
    id: string,
    scope: ViewScope,
    projectName: string,
    state: vscode.TreeItemCollapsibleState,
  ): vscode.TreeItem {
    const item = new vscode.TreeItem(label, state);
    item.id = id;
    // 案件の行にだけ、更新ボタンを出す(package.json の menus)
    if (scope.kind === "project") item.contextValue = "project";
    item.command = { command: OPEN_COMMAND, title: "開く", arguments: [projectName, scope] };
    return item;
  }
}
