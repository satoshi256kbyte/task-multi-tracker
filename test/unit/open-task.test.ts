import { describe, expect, it, vi } from "vitest";
import type { ResolvedSource } from "../../src/config/settings";
import type { CacheFile, Task } from "../../src/core/types";
import { openTask, resolveOpenableUrl } from "../../src/extension/open-task";

const SOURCE: ResolvedSource = {
  sourceId: "github:github.com/org/a",
  key: "github:github.com/org/a",
  service: "github",
  host: "github.com",
  url: "https://github.com/org/a",
  label: "org/a",
};
const LOCAL: ResolvedSource = {
  sourceId: "github:127.0.0.1:18081/org/a",
  key: "github:127.0.0.1:18081/org/a",
  service: "github",
  host: "127.0.0.1:18081",
  url: "http://127.0.0.1:18081/org/a",
  label: "org/a(127.0.0.1:18081)",
};

function task(id: string, url: string): Task {
  return {
    id,
    kind: "issue",
    service: "github",
    title: "課題",
    status: "open",
    closed: false,
    assignee: null,
    start: null,
    due: null,
    url,
    closedAt: null,
    updatedAt: "2026-12-01T00:00:00Z",
    refs: [],
    commentRefs: [],
    review: null,
  };
}

function cacheOf(source: ResolvedSource, tasks: Task[]): CacheFile {
  return {
    version: 5,
    sources: {
      [source.key]: {
        fetchedAt: "2026-12-01T00:00:00Z",
        complete: true,
        tasks,
        commentsSince: null,
        refetch: null,
      },
    },
  };
}

describe("resolveOpenableUrl", () => {
  it("控えにある id の https:// の URL を返す", () => {
    const url = "https://github.com/org/a/issues/1";
    expect(resolveOpenableUrl("t1", [SOURCE], cacheOf(SOURCE, [task("t1", url)]))).toBe(url);
  });

  it("大文字小文字だけ違うホストは開く", () => {
    const url = "https://GitHub.COM/org/a/issues/1";
    expect(resolveOpenableUrl("t1", [SOURCE], cacheOf(SOURCE, [task("t1", url)]))).toBe(url);
  });

  it("控えにない id は開かない", () => {
    const cache = cacheOf(SOURCE, [task("t1", "https://github.com/org/a/issues/1")]);
    expect(resolveOpenableUrl("nothing", [SOURCE], cache)).toBeNull();
  });

  it("案件の取得元でない控えの項目は見ない", () => {
    const cache = cacheOf(SOURCE, [task("t1", "https://github.com/org/a/issues/1")]);
    expect(resolveOpenableUrl("t1", [LOCAL], cache)).toBeNull();
  });

  it.each([
    ["https:// でない", "http://github.com/org/a/issues/1"],
    ["別のスキーム", "javascript:alert(1)"],
    ["ファイル", "file:///etc/passwd"],
    ["@ 付き(ユーザー情報)", "https://user@github.com/org/a/issues/1"],
    ["@ で別のホストを隠す", "https://github.com@evil.example/org/a/issues/1"],
    ["前方一致だけ同じ", "https://github.com.evil.example/org/a/issues/1"],
    ["ポート違い", "https://github.com:8443/org/a/issues/1"],
    ["解析できない", "https://"],
  ])("%s URL は開かない", (_name, url) => {
    expect(resolveOpenableUrl("t1", [SOURCE], cacheOf(SOURCE, [task("t1", url)]))).toBeNull();
  });

  it("取得元がポート付きなら、同じポートだけ開く", () => {
    const same = "https://127.0.0.1:18081/org/a/issues/1";
    const other = "https://127.0.0.1:18082/org/a/issues/1";
    expect(resolveOpenableUrl("t1", [LOCAL], cacheOf(LOCAL, [task("t1", same)]))).toBe(same);
    expect(resolveOpenableUrl("t1", [LOCAL], cacheOf(LOCAL, [task("t1", other)]))).toBeNull();
  });
});

describe("openTask", () => {
  it("開ける id だけ open を呼ぶ", async () => {
    const open = vi.fn(() => Promise.resolve(true));
    const url = "https://github.com/org/a/issues/1";
    const cache = cacheOf(SOURCE, [task("t1", url)]);
    await openTask("t1", [SOURCE], cache, open);
    await openTask("zzz", [SOURCE], cache, open);
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith(url);
  });
});
