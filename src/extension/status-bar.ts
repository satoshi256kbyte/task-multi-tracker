// 更新中の表示(docs/画面構成.md「更新中の表示」)。
import * as vscode from "vscode";

export class RefreshStatus implements vscode.Disposable {
  private readonly item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left);

  constructor() {
    this.item.text = "$(sync~spin) Task Multi Tracker: 更新中";
    this.item.name = "Task Multi Tracker";
  }

  show(): void {
    this.item.show();
  }

  hide(): void {
    this.item.hide();
  }

  dispose(): void {
    this.item.dispose();
  }
}
