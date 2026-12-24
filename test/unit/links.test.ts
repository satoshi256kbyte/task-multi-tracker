import { describe, expect, it } from "vitest";
import { buildLinks } from "../../src/core/links";
import type { Task } from "../../src/core/types";

type T = Pick<Task, "id" | "kind" | "refs" | "commentRefs">;

const issue = (id: string, refs: string[] = [], commentRefs: string[] = []): T => ({
  id,
  kind: "issue",
  refs,
  commentRefs,
});
const pr = (id: string, refs: string[] = [], commentRefs: string[] = []): T => ({
  id,
  kind: "pull_request",
  refs,
  commentRefs,
});
const mr = (id: string, refs: string[] = [], commentRefs: string[] = []): T => ({
  id,
  kind: "merge_request",
  refs,
  commentRefs,
});

describe("buildLinks", () => {
  it("PR の本文に課題の id があれば、強さ body でつなぐ", () => {
    expect(buildLinks([issue("github:h/o/r#1"), pr("github:h/o/r#2", ["github:h/o/r#1"])])).toEqual(
      [{ issueId: "github:h/o/r#1", branchId: "github:h/o/r#2", strength: "body" }],
    );
  });

  it("課題の本文に PR の id があっても、つなぐ", () => {
    expect(buildLinks([issue("gitlab:h/g/p#1", ["gitlab:h/g/p!2"]), mr("gitlab:h/g/p!2")])).toEqual(
      [{ issueId: "gitlab:h/g/p#1", branchId: "gitlab:h/g/p!2", strength: "body" }],
    );
  });

  it("commentRefs にしかなければ comment、両方にあれば body", () => {
    const links = buildLinks([issue("a#1"), pr("a#2", [], ["a#1"]), pr("a#3", ["a#1"], ["a#1"])]);
    expect(links).toEqual([
      { issueId: "a#1", branchId: "a#2", strength: "comment" },
      { issueId: "a#1", branchId: "a#3", strength: "body" },
    ]);
  });

  it("課題どうし、PR どうしはつながない", () => {
    expect(buildLinks([issue("a#1", ["a#2"]), issue("a#2")])).toEqual([]);
    expect(buildLinks([pr("a#1", ["a#2"]), pr("a#2", ["a#1"])])).toEqual([]);
    expect(buildLinks([pr("a#1", ["a!2"]), mr("a!2")])).toEqual([]);
  });

  it("知らない id への参照は無視する", () => {
    expect(buildLinks([issue("a#1"), pr("a#2", ["a#99"])])).toEqual([]);
  });

  it("backlog-key は、id が /キー で終わる Backlog の課題が1つのときだけ当てる", () => {
    const one = buildLinks([
      issue("backlog:x.backlog.com/PROJ-1"),
      pr("github:h/o/r#2", ["backlog-key:PROJ-1"]),
    ]);
    expect(one).toEqual([
      { issueId: "backlog:x.backlog.com/PROJ-1", branchId: "github:h/o/r#2", strength: "body" },
    ]);
    const two = buildLinks([
      issue("backlog:x.backlog.com/PROJ-1"),
      issue("backlog:y.backlog.com/PROJ-1"),
      pr("github:h/o/r#2", ["backlog-key:PROJ-1"]),
    ]);
    expect(two).toEqual([]);
    expect(
      buildLinks([issue("backlog:x.backlog.com/PROJ-11"), pr("a#2", ["backlog-key:PROJ-1"])]),
    ).toEqual([]);
  });

  it("1つの PR が複数の課題につながる", () => {
    const links = buildLinks([issue("a#1"), issue("a#2"), pr("a#3", ["a#1", "a#2"])]);
    expect(links.map((l) => l.issueId)).toEqual(["a#1", "a#2"]);
  });

  it("本文とコメントの両方から同じ組が見つかると、順番によらず body になる", () => {
    const body = { issueId: "a#1", branchId: "a#2", strength: "body" };
    expect(buildLinks([issue("a#1", ["a#2"]), pr("a#2", [], ["a#1"])])).toEqual([body]);
    expect(buildLinks([pr("a#2", [], ["a#1"]), issue("a#1", ["a#2"])])).toEqual([body]);
    expect(buildLinks([issue("a#1", [], ["a#2"]), pr("a#2", ["a#1"])])).toEqual([body]);
    expect(buildLinks([pr("a#2", ["a#1"]), issue("a#1", [], ["a#2"])])).toEqual([body]);
  });

  it("backlog-key は、Backlog 以外の課題や PR には当てない", () => {
    expect(buildLinks([issue("gitlab:h/g/PROJ-1"), pr("a#2", ["backlog-key:PROJ-1"])])).toEqual([]);
    expect(
      buildLinks([
        { id: "backlog:x/PROJ-1", kind: "pull_request", refs: [], commentRefs: [] },
        pr("a#2", ["backlog-key:PROJ-1"]),
      ]),
    ).toEqual([]);
  });

  it("結果は課題の id、枝の id の昇順で、入力の順番に左右されない", () => {
    const links = buildLinks([
      pr("a#9", ["a#2", "a#1"]),
      pr("a#5", ["a#2", "a#1"]),
      issue("a#2"),
      issue("a#1"),
    ]);
    expect(links.map((l) => `${l.issueId}>${l.branchId}`)).toEqual([
      "a#1>a#5",
      "a#1>a#9",
      "a#2>a#5",
      "a#2>a#9",
    ]);
  });
});
