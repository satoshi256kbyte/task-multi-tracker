import assert from "node:assert/strict";
import { NotificationType, Workbench } from "vscode-extension-tester";
import { openTree, projectLabels } from "../support/ui";

describe("view-project-tasks/view-a-project-without-connections", () => {
  it("取得元のない案件は一覧に出ず、案件名だけで通知される(FR-023、FR-014)", async () => {
    await openTree();
    const labels = await projectLabels();
    assert.ok(labels.includes("案件A") && labels.includes("案件B"));
    assert.ok(!labels.includes("案件C"));

    const center = await new Workbench().openNotificationsCenter();
    const messages = await Promise.all(
      (await center.getNotifications(NotificationType.Any)).map((n) => n.getMessage()),
    );
    const issue = messages.find((m) => m.includes("案件C"));
    assert.equal(typeof issue, "string");
    assert.ok(issue?.includes("取得元"));
    // URL や設定の値は入らない
    assert.ok(!issue?.includes("127.0.0.1"));
    await center.close();
  });
});
