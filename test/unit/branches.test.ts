import { describe, expect, it } from "vitest";
import { ganttEntries } from "../../src/core/branches";
import type { Link } from "../../src/core/links";
import type { TaskView } from "../../src/core/messages";
import type { ViewFilter } from "../../src/core/view-state";

function view(
  id: string,
  kind: TaskView["kind"],
  service: TaskView["service"] = "github",
  closed = false,
): TaskView {
  return {
    id,
    kind,
    service,
    title: id,
    status: "open",
    closed,
    start: null,
    due: null,
    closedAt: null,
    updatedAt: "2026-12-01T00:00:00Z",
    sourceKey: `${service}:s`,
    sourceLabel: "s",
    assigneeName: null,
    assigneeTip: null,
    review: null,
  };
}

const all: ViewFilter = { services: ["backlog", "github", "gitlab"], sourceKey: null };
const link = (issueId: string, branchId: string): Link => ({ issueId, branchId, strength: "body" });
const shape = (entries: ReturnType<typeof ganttEntries>["entries"]) =>
  entries.map((e) => `${e.kind}:${e.task.id}`);

describe("ganttEntries", () => {
  it("課題のすぐ下に、枝を id の昇順で並べる", () => {
    const tasks = [
      view("i1", "issue"),
      view("i2", "issue"),
      view("p3", "pull_request"),
      view("p2", "pull_request"),
    ];
    const { entries, unlinked } = ganttEntries(tasks, [link("i1", "p3"), link("i1", "p2")], all);
    expect(shape(entries)).toEqual(["issue:i1", "branch:p2", "branch:p3", "issue:i2"]);
    expect(unlinked).toBe(0);
  });

  it("枝が3つ以上でも、入力の順番によらず id の昇順になる", () => {
    const tasks = [
      view("i1", "issue"),
      view("p2", "pull_request"),
      view("p1", "pull_request"),
      view("p3", "pull_request"),
    ];
    const links = [link("i1", "p2"), link("i1", "p3"), link("i1", "p1")];
    const { entries } = ganttEntries(tasks, links, all);
    expect(shape(entries)).toEqual(["issue:i1", "branch:p1", "branch:p2", "branch:p3"]);
  });

  it("完了した PR は枝に出ず、ほかの PR と MR の数に入る", () => {
    const tasks = [view("i1", "issue"), view("p1", "pull_request", "github", true)];
    const result = ganttEntries(tasks, [link("i1", "p1")], all);
    expect(shape(result.entries)).toEqual(["issue:i1"]);
    expect(result.unlinked).toBe(1);
  });

  it("同じ PR は、つながった複数の課題の下に出る", () => {
    const tasks = [view("i1", "issue"), view("i2", "issue"), view("p1", "pull_request")];
    const { entries, unlinked } = ganttEntries(tasks, [link("i1", "p1"), link("i2", "p1")], all);
    expect(shape(entries)).toEqual(["issue:i1", "branch:p1", "issue:i2", "branch:p1"]);
    expect(unlinked).toBe(0);
  });

  it("課題が隠れたら枝も隠れ、別の見える課題の下には出る", () => {
    const tasks = [
      view("b1", "issue", "backlog"),
      view("i2", "issue", "gitlab"),
      view("p1", "pull_request"),
    ];
    const links = [link("b1", "p1"), link("i2", "p1")];
    const hidden = ganttEntries(tasks, links, { services: ["github", "gitlab"], sourceKey: null });
    expect(shape(hidden.entries)).toEqual(["issue:i2", "branch:p1"]);
    const none = ganttEntries(tasks, [link("b1", "p1")], {
      services: ["github", "gitlab"],
      sourceKey: null,
    });
    expect(shape(none.entries)).toEqual(["issue:i2"]);
    expect(none.unlinked).toBe(1);
  });

  it("PR のサービスの印を外すと枝が隠れ、数にも入らない", () => {
    const tasks = [view("i1", "issue", "gitlab"), view("p1", "pull_request", "github")];
    const result = ganttEntries(tasks, [link("i1", "p1")], {
      services: ["gitlab"],
      sourceKey: null,
    });
    expect(shape(result.entries)).toEqual(["issue:i1"]);
    expect(result.unlinked).toBe(0);
  });

  it("枝にならない PR と MR を数える。課題が0件でも数える", () => {
    const tasks = [view("p1", "pull_request"), view("m1", "merge_request", "gitlab")];
    const result = ganttEntries(tasks, [], all);
    expect(result.entries).toEqual([]);
    expect(result.unlinked).toBe(2);
  });
});
