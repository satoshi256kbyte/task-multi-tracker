import assert from "node:assert/strict";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { openFolderWithSettings, WORKSPACE_PROJECT, WORKSPACE_SETTINGS } from "../support/folder";
import { projectLabels } from "../support/ui";

// 制限モードでは、ワークスペースの設定を使わず、通信もしない(FR-010、FR-011、SC-003)。
// 「信頼する」の操作は ExTester で確かめられていないため、信頼後の切り替えは quickstart の手動の確認で行う(research R-06)
describe("view-project-tasks/ignore-projects-of-an-untrusted-folder", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("ユーザーの案件だけが並び、ワークスペースの案件は出ない。通信は0回", async () => {
    await openFolderWithSettings(WORKSPACE_SETTINGS);
    const labels = await projectLabels();
    assert.ok(labels.includes("案件A"));
    assert.ok(!labels.includes(WORKSPACE_PROJECT));
    assert.equal(api.requests.length, 0);
  });
});
