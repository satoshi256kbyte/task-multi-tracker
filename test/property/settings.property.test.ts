import path from "node:path";
import { fc, test } from "@fast-check/vitest";
import { describe, expect } from "vitest";
import { parseSettings } from "../../src/config/settings";

const WS = "/work/space";
const URL = "https://example.backlog.com/projects/DEMO";

const segment = fc.constantFrom("..", ".", "a", "b", "data", "..x");
const relative = fc
  .array(segment, { minLength: 0, maxLength: 8 })
  .map((parts) => [...parts, "x.csv"].join("/"));

/** 区切りごとに深さを数えて、ワークスペースの外に出るかを決める(path に頼らない) */
function escapes(value: string): boolean {
  let depth = 0;
  for (const part of value.split("/")) {
    if (part === "..") depth -= 1;
    else if (part !== ".") depth += 1;
    if (depth < 0) return true;
  }
  return false;
}

describe("csv の相対パス(FR-013)", () => {
  test.prop([relative])(
    "解決後にワークスペースの外になる値は csv として使われず、中なら中の場所になる",
    (value) => {
      const r = parseSettings([{ name: "A", sources: [{ url: URL, csv: value }] }], [], {
        origin: "workspace",
        home: "/home/demo",
        workspaceFolder: WS,
      });
      const csv = r.projects[0]?.sources[0]?.csv;
      if (escapes(value)) {
        expect(r.projects).toEqual([]);
        expect(csv).toBeUndefined();
      } else {
        expect(csv).toBeDefined();
        expect(path.relative(WS, csv ?? "").split(path.sep)[0]).not.toBe("..");
        expect(csv?.startsWith(`${WS}/`)).toBe(true);
      }
      expect(JSON.stringify(r.issues)).not.toContain(value);
    },
  );

  test.prop([relative])("ユーザー設定の相対パスは、どんな値でも使われない", (value) => {
    const r = parseSettings([{ name: "A", sources: [{ url: URL, csv: value }] }], [], {
      origin: "user",
      home: "/home/demo",
      workspaceFolder: WS,
    });
    expect(r.projects).toEqual([]);
  });
});
