import { describe, expect, it } from "vitest";
import { parseSettingsMessage } from "../../src/core/settings-messages";

const draft = {
  projects: [
    {
      name: "案件A",
      key: "A",
      sources: [{ url: "https://github.com/o/r", startField: "", dueField: "", csv: "" }],
    },
  ],
  credentials: [{ urlPrefix: "https://github.com/", service: "", tokenEnv: "GITHUB_TOKEN" }],
  members: [{ name: "山田", accounts: ["yamada"] }],
};

describe("parseSettingsMessage(FR-016、FR-028)", () => {
  it("知っている4つの種類の形だけ通す", () => {
    expect(parseSettingsMessage({ type: "ready" })).toEqual({ type: "ready" });
    expect(parseSettingsMessage({ type: "load", target: "global" })).toEqual({
      type: "load",
      target: "global",
    });
    expect(parseSettingsMessage({ type: "save", target: "workspace", draft })).toEqual({
      type: "save",
      target: "workspace",
      draft,
    });
    expect(parseSettingsMessage({ type: "draft", target: "global", draft })).toEqual({
      type: "draft",
      target: "global",
      draft,
    });
  });

  it("取得元の csv が文字列でないか、ないメッセージは捨てる", () => {
    const withCsv = (csv: unknown) => ({
      ...draft,
      projects: [
        {
          ...draft.projects[0],
          sources: [{ url: "https://x/", startField: "", dueField: "", csv }],
        },
      ],
    });
    expect(parseSettingsMessage({ type: "save", target: "global", draft: withCsv(1) })).toBeNull();
    expect(
      parseSettingsMessage({ type: "save", target: "global", draft: withCsv(undefined) }),
    ).toBeNull();
    expect(
      parseSettingsMessage({ type: "save", target: "global", draft: withCsv("~/a.csv") }),
    ).not.toBeNull();
  });

  it("知らない種類と、環境変数の名前を含む知らないメッセージは捨てる", () => {
    expect(parseSettingsMessage({ type: "presence", names: ["AWS_SECRET_ACCESS_KEY"] })).toBeNull();
    expect(parseSettingsMessage({ type: "ready", names: ["GITHUB_TOKEN"] })).toEqual({
      type: "ready",
    });
    expect(parseSettingsMessage(null)).toBeNull();
    expect(parseSettingsMessage("ready")).toBeNull();
    expect(parseSettingsMessage({})).toBeNull();
  });

  it("target が global と workspace 以外なら捨てる", () => {
    expect(parseSettingsMessage({ type: "load", target: "other" })).toBeNull();
    expect(parseSettingsMessage({ type: "load" })).toBeNull();
    expect(parseSettingsMessage({ type: "save", target: "folder", draft })).toBeNull();
  });

  it("下書きの形が違えば捨てる", () => {
    expect(parseSettingsMessage({ type: "save", target: "global", draft: {} })).toBeNull();
    expect(
      parseSettingsMessage({
        type: "save",
        target: "global",
        draft: { ...draft, members: [{ name: 1, accounts: [] }] },
      }),
    ).toBeNull();
    expect(
      parseSettingsMessage({
        type: "save",
        target: "global",
        draft: { ...draft, members: [{ name: "a", accounts: [1] }] },
      }),
    ).toBeNull();
  });

  it("上限を超えたら捨てる(各表1,000行、取得元と表記1,000個、文字列4,096文字)", () => {
    const rows = (n: number) => Array.from({ length: n }, () => ({ name: "a", accounts: ["x"] }));
    const ok = (members: unknown) =>
      parseSettingsMessage({ type: "save", target: "global", draft: { ...draft, members } });
    expect(ok(rows(1000))).not.toBeNull();
    expect(ok(rows(1001))).toBeNull();
    expect(ok([{ name: "a", accounts: Array.from({ length: 1000 }, () => "x") }])).not.toBeNull();
    expect(ok([{ name: "a", accounts: Array.from({ length: 1001 }, () => "x") }])).toBeNull();
    expect(ok([{ name: "a".repeat(4096), accounts: ["x"] }])).not.toBeNull();
    expect(ok([{ name: "a".repeat(4097), accounts: ["x"] }])).toBeNull();
    const sources = (n: number) =>
      Array.from({ length: n }, () => ({ url: "u", startField: "", dueField: "", csv: "" }));
    const projects = (n: number, m: number) =>
      Array.from({ length: n }, () => ({ name: "p", key: "", sources: sources(m) }));
    const okP = (p: unknown) =>
      parseSettingsMessage({ type: "draft", target: "global", draft: { ...draft, projects: p } });
    expect(okP(projects(1, 1000))).not.toBeNull();
    expect(okP(projects(1, 1001))).toBeNull();
    expect(okP(projects(1001, 1))).toBeNull();
    const creds = (n: number) =>
      Array.from({ length: n }, () => ({ urlPrefix: "u", service: "", tokenEnv: "A" }));
    const okC = (c: unknown) =>
      parseSettingsMessage({
        type: "draft",
        target: "global",
        draft: { ...draft, credentials: c },
      });
    expect(okC(creds(1000))).not.toBeNull();
    expect(okC(creds(1001))).toBeNull();
    expect(okC([{ urlPrefix: "u".repeat(4097), service: "", tokenEnv: "A" }])).toBeNull();
  });
});
