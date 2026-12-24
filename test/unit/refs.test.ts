import { describe, expect, it } from "vitest";
import { extractRefs } from "../../src/core/refs";

const GH = "github:github.com/org/repo#1";
const GL_ISSUE = "gitlab:gitlab.com/group/sub/proj#5";
const GL_MR = "gitlab:gitlab.com/group/sub/proj!6";
const BL = "backlog:example.backlog.com/PROJ-1";

describe("extractRefs: 参照にする3つの書き方(FR-001)", () => {
  it("GitHub の課題とプルリクエストの URL を、タスクの id の形にする", () => {
    const text =
      "see https://github.com/org/other/issues/7 and https://github.com/org/other/pull/8.";
    expect(extractRefs(text, GH)).toEqual([
      "github:github.com/org/other#7",
      "github:github.com/org/other#8",
    ]);
  });

  it("GitLab の課題とマージリクエストの URL を、タスクの id の形にする", () => {
    const text =
      "https://gitlab.com/group/sub/proj/-/issues/3 https://gitlab.com/group/sub/proj/-/merge_requests/4";
    expect(extractRefs(text, GH)).toEqual([
      "gitlab:gitlab.com/group/sub/proj#3",
      "gitlab:gitlab.com/group/sub/proj!4",
    ]);
  });

  it("Backlog の課題の URL を、タスクの id の形にする", () => {
    expect(extractRefs("https://example.backlog.com/view/PROJ-12", GH)).toEqual([
      "backlog:example.backlog.com/PROJ-12",
    ]);
  });

  it("URL のホストとパスは小文字にそろえる", () => {
    expect(extractRefs("https://GitHub.com/Org/Repo/issues/7", GH)).toEqual([
      "github:github.com/org/repo#7",
    ]);
  });

  it("同じ取得元の #n と !n は、文があるタスクの取得元の id にする", () => {
    expect(extractRefs("fixes #12", GH)).toEqual(["github:github.com/org/repo#12"]);
    expect(extractRefs("fixes #12 and !13", GL_ISSUE)).toEqual([
      "gitlab:gitlab.com/group/sub/proj#12",
      "gitlab:gitlab.com/group/sub/proj!13",
    ]);
    expect(extractRefs("refs #12", GL_MR)).toEqual(["gitlab:gitlab.com/group/sub/proj#12"]);
  });

  it("GitHub と Backlog では !n を、Backlog では #n も読まない", () => {
    expect(extractRefs("!13", GH)).toEqual([]);
    expect(extractRefs("#12 !13", BL)).toEqual([]);
  });

  it("Backlog の課題キーを backlog-key: の形にする", () => {
    expect(extractRefs("PROJ-123 と A_B2-9 を直す", GH)).toEqual([
      "backlog-key:PROJ-123",
      "backlog-key:A_B2-9",
    ]);
  });

  it("課題キーは、前後が英数字やアンダースコアなら読まない", () => {
    expect(extractRefs("xPROJ-1 PROJ-1x _PROJ-1 PROJ-1_ proj-1", GH)).toEqual([]);
  });

  it("ほかの書き方(owner/repo#12 など)は読まない", () => {
    expect(extractRefs("other/repo#12 and see https://example.com/a/b", GH)).toEqual([]);
  });

  it("URL の中の #n や課題キーは、別の参照として読まない", () => {
    expect(extractRefs("https://example.com/page#123 https://example.com/PROJ-9", GH)).toEqual([]);
  });
});

describe("extractRefs: 除くもの(FR-002)", () => {
  it("自分自身は除く", () => {
    expect(extractRefs("#1 https://github.com/org/repo/issues/1", GH)).toEqual([]);
    expect(extractRefs("PROJ-1 https://example.backlog.com/view/PROJ-1", BL)).toEqual([]);
  });

  it("重複は、先に出た方の1つにする", () => {
    expect(extractRefs("#2 #3 #2 https://github.com/org/repo/issues/3", GH)).toEqual([
      "github:github.com/org/repo#3",
      "github:github.com/org/repo#2",
    ]);
  });

  it("&#39; のような文字参照と、URL の # 以降は拾わない", () => {
    expect(extractRefs("it&#39;s https://github.com/o/r/issues/5#issuecomment-99", GH)).toEqual([
      "github:github.com/o/r#5",
    ]);
  });
});

describe("extractRefs: 数の上限(FR-001、FR-002)", () => {
  it("50件で打ち切り、先に出た50件を残す", () => {
    const text = Array.from({ length: 80 }, (_, i) => `#${String(i + 2)}`).join(" ");
    const refs = extractRefs(text, GH);
    expect(refs).toHaveLength(50);
    expect(refs[0]).toBe("github:github.com/org/repo#2");
    expect(refs[49]).toBe("github:github.com/org/repo#51");
  });

  it("10,000文字より後ろは読まない", () => {
    const filler = "x".repeat(10_000);
    expect(extractRefs(`${filler} #2`, GH)).toEqual([]);
    expect(extractRefs(`${filler.slice(0, 9_995)} #2`, GH)).toEqual([
      "github:github.com/org/repo#2",
    ]);
  });
});
