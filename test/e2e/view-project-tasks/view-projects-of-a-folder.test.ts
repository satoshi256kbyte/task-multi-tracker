import assert from "node:assert/strict";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { openFolderWithSettings, WORKSPACE_PROJECT, WORKSPACE_SETTINGS } from "../support/folder";
import { projectLabels } from "../support/ui";

// 信頼しているフォルダーで、ワークスペースの設定を読む(FR-006、FR-009、FR-011)
describe("view-project-tasks/view-projects-of-a-folder", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("ワークスペースの案件だけが並び、ユーザーの案件は出ない。開いただけでは通信しない", async () => {
    await openFolderWithSettings(WORKSPACE_SETTINGS);
    assert.deepEqual(await projectLabels(), [WORKSPACE_PROJECT]);
    assert.equal(api.requests.length, 0);
  });
});
