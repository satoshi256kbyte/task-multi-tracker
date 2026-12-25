// 案件を書いた .vscode/settings.json を持つ小さなフォルダーを作って、VS Code で開く。
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { VSBrowser } from "vscode-extension-tester";

export const WORKSPACE_PROJECT = "ワークスペース案件";

/** フォルダーの設定。取得元は偽の API(18081)の1つだけ */
export const WORKSPACE_SETTINGS = {
  "taskMultiTracker.projects": [
    { name: WORKSPACE_PROJECT, sources: ["http://127.0.0.1:18081/org/ws-repo"] },
  ],
  "taskMultiTracker.members": [{ name: "ワークスペースの人", accounts: ["ws-user"] }],
};

export async function openFolderWithSettings(settings: Record<string, unknown>): Promise<string> {
  const folder = await mkdtemp(path.join(os.tmpdir(), "tmt-workspace-"));
  await mkdir(path.join(folder, ".vscode"));
  await writeFile(path.join(folder, ".vscode", "settings.json"), JSON.stringify(settings));
  await VSBrowser.instance.openResources(folder);
  return folder;
}
