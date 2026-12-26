import assert from "node:assert/strict";
import { startFakeApi } from "../../fake-api/server";
import type { FakeApi } from "../../fake-api/server";
import { FAKE_API_PORTS } from "../support/env";
import { openFolderWithSettings } from "../support/folder";
import { projectLabels } from "../support/ui";

// 制限モードでは、ワークスペースの設定の csv を使わない(FR-014、US4-5)。untrusted の回で動かす
describe("refresh-project-tasks/ignore-csv-of-an-untrusted-folder", () => {
  let api: FakeApi;
  before(async () => {
    api = await startFakeApi(Object.values(FAKE_API_PORTS));
  });
  after(async () => {
    await api.close();
  });

  it("ワークスペースの csv の案件は出ず、ユーザーの案件だけが並ぶ。通信は0回", async () => {
    await openFolderWithSettings({
      "taskMultiTracker.projects": [
        {
          name: "WS制限CSV",
          sources: [
            {
              url: `http://127.0.0.1:${String(FAKE_API_PORTS.backlog)}/projects/WSUNT`,
              csv: "data/demo.csv",
            },
          ],
        },
      ],
    });
    const labels = await projectLabels();
    assert.ok(labels.includes("案件A"));
    assert.ok(!labels.includes("WS制限CSV"));
    assert.equal(api.requests.length, 0);
  });
});
