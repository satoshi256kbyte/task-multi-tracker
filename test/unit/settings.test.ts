import { describe, expect, it } from "vitest";
import { parseSettings, readSettings, type ConfigReader } from "../../src/config/settings";

const project = (name: string, sources: unknown[]) => ({ name, sources });

describe("csv の取得元(FR-002、FR-015、Q4)", () => {
  const one = (source: unknown, credentials: unknown[] = []) => {
    const r = parseSettings([project("A", [source])], credentials);
    return { source: r.projects[0]?.sources[0], issues: r.issues };
  };

  it("csv を持つ Backlog の取得元は、ResolvedSource.csv に絶対パスを持つ", () => {
    const { source, issues } = one({
      url: "https://example.backlog.com/projects/DEMO",
      csv: "/data/exports/demo.csv",
    });
    expect(issues).toEqual([]);
    expect(source).toMatchObject({
      key: "backlog:example.backlog.com/projects/DEMO",
      service: "backlog",
      csv: "/data/exports/demo.csv",
    });
  });

  it("credentials も環境変数もなくても使える", () => {
    const { source, issues } = one(
      { url: "https://example.backlog.com/projects/DEMO", csv: "/data/exports/demo.csv" },
      [],
    );
    expect(issues).toEqual([]);
    expect(source).toBeDefined();
  });

  it("独自のホストでも、Backlog の URL の形(/projects/<キー>)なら Backlog として読む", () => {
    const { source } = one({
      url: "https://backlog.example.test/projects/DEMO",
      csv: "/data/exports/demo.csv",
    });
    expect(source).toMatchObject({ service: "backlog", csv: "/data/exports/demo.csv" });
  });

  it("csv がなければ、csv は付かない", () => {
    const { source } = one("https://example.backlog.com/projects/DEMO");
    expect(source).toBeDefined();
    expect(source?.csv).toBeUndefined();
  });

  it("Backlog 以外の URL に csv を書くと、その案件を出さずに、場所だけを通知する", () => {
    const r = parseSettings(
      [project("A", [{ url: "https://github.com/org/repo", csv: "/data/exports/demo.csv" }])],
      [],
    );
    expect(r.projects).toEqual([]);
    expect(r.issues).toEqual(["案件「A」の sources[0] の形が違います"]);
    expect(JSON.stringify(r.issues)).not.toContain("demo.csv");
  });

  it("csv が文字列でなければ、形の違いとして通知する", () => {
    const r = parseSettings(
      [project("A", [{ url: "https://example.backlog.com/projects/DEMO", csv: 1 }])],
      [],
    );
    expect(r.projects).toEqual([]);
    expect(r.issues).toEqual(["案件「A」の sources[0] の形が違います"]);
  });
});

describe("csv の場所の決め(FR-013、FR-014、FR-015、Q5)", () => {
  const HOME = "/home/demo";
  const WS = "/work/space";
  const URL = "https://example.backlog.com/projects/DEMO";
  const load = (
    csv: unknown,
    origin: "user" | "workspace",
    workspaceFolder: string | null = WS,
  ) => {
    const r = parseSettings([project("A", [{ url: URL, csv }])], [], {
      origin,
      home: HOME,
      ...(workspaceFolder === null ? {} : { workspaceFolder }),
    });
    return { csv: r.projects[0]?.sources[0]?.csv, shown: r.projects.length, issues: r.issues };
  };
  const rejected = { csv: undefined, shown: 0, issues: ["案件「A」の sources[0] の形が違います"] };

  it("末尾が .csv でないと、案件を出さずに通知する(US4-1)", () => {
    expect(load("/data/demo.txt", "workspace")).toEqual(rejected);
    expect(load("/data/demo.csv.bak", "user")).toEqual(rejected);
  });

  it("末尾が .CSV でも読める(US4-2)", () => {
    expect(load("/data/DEMO.CSV", "user")).toMatchObject({ csv: "/data/DEMO.CSV", shown: 1 });
  });

  it("~/ はホームからの場所になる。ワークスペースの設定でも使える(US4-3、Q5)", () => {
    expect(load("~/exports/demo.csv", "user").csv).toBe("/home/demo/exports/demo.csv");
    expect(load("~/exports/demo.csv", "workspace").csv).toBe("/home/demo/exports/demo.csv");
  });

  it("絶対パスは、ワークスペースの設定でも使える(Q5)", () => {
    expect(load("/data/demo.csv", "workspace").csv).toBe("/data/demo.csv");
  });

  it("ワークスペースの設定の相対パスは、ワークスペースのフォルダーからの場所になる(US4-4)", () => {
    expect(load("exports/demo.csv", "workspace").csv).toBe("/work/space/exports/demo.csv");
    expect(load("./a/../demo.csv", "workspace").csv).toBe("/work/space/demo.csv");
  });

  it("解決後にワークスペースの外になる相対パスは、案件を出さずに通知する(US4-7)", () => {
    expect(load("../demo.csv", "workspace")).toEqual(rejected);
    expect(load("a/../../demo.csv", "workspace")).toEqual(rejected);
    expect(load("..", "workspace")).toEqual(rejected);
  });

  it("名前が .. で始まるだけのファイルは、外ではない", () => {
    expect(load("..demo.csv", "workspace").csv).toBe("/work/space/..demo.csv");
  });

  it("ワークスペースのフォルダーがないと、相対パスは使えない", () => {
    expect(load("demo.csv", "workspace", null)).toEqual(rejected);
  });

  it("ユーザー設定の相対パスは、案件を出さずに通知する(US4-8)", () => {
    expect(load("exports/demo.csv", "user")).toEqual(rejected);
    expect(load("./demo.csv", "user")).toEqual(rejected);
  });

  it("Backlog 以外の URL に csv を書くと、案件を出さずに通知する(US4-6)", () => {
    const r = parseSettings(
      [project("A", [{ url: "https://gitlab.com/g/p", csv: "/data/demo.csv" }])],
      [],
      { origin: "user", home: HOME },
    );
    expect(r.projects).toEqual([]);
    expect(r.issues).toEqual(["案件「A」の sources[0] の形が違います"]);
  });

  it("通知にパスを入れない(FR-012)", () => {
    expect(JSON.stringify(load("../secret/demo.csv", "workspace").issues)).not.toContain("secret");
  });
});

describe("制限モードの csv(FR-014、US4-5)", () => {
  const source = {
    url: "https://example.backlog.com/projects/DEMO",
    csv: "/data/ws.csv",
  };
  const reader = (globalValue: unknown, workspaceValue: unknown): ConfigReader => ({
    inspect: (section) => (section === "projects" ? { globalValue, workspaceValue } : undefined),
  });
  const env = { home: "/home/demo", workspaceFolder: "/work/space" };

  it("制限モードでは、ワークスペースの csv を使わない", () => {
    const user = [project("U", ["https://example.backlog.com/projects/DEMO"])];
    const r = readSettings(reader(user, [project("W", [source])]), false, env);
    expect(r.projects.map((p) => p.name)).toEqual(["U"]);
    expect(r.projects.flatMap((p) => p.sources.map((s) => s.csv))).toEqual([undefined]);
  });

  it("制限モードでユーザー設定がなければ、案件は出ない", () => {
    const r = readSettings(reader(undefined, [project("W", [source])]), false, env);
    expect(r.projects).toEqual([]);
  });

  it("信頼しているときは、ワークスペースの相対パスを使い、ユーザー設定の相対パスは使わない", () => {
    const rel = { ...source, csv: "x/ws.csv" };
    const ws = readSettings(reader(undefined, [project("W", [rel])]), true, env);
    expect(ws.projects[0]?.sources[0]?.csv).toBe("/work/space/x/ws.csv");
    const user = readSettings(reader([project("U", [rel])], undefined), true, env);
    expect(user.projects).toEqual([]);
  });
});
