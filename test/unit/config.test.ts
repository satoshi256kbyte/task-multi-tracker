import { describe, expect, it } from "vitest";
import { parseSettings, readSettings, type ConfigReader } from "../../src/config/settings";

function reader(values: Record<string, { globalValue?: unknown; workspaceValue?: unknown }>) {
  const r: ConfigReader = { inspect: (section) => values[section] };
  return r;
}

const project = (name: string, sources: unknown[]) => ({ name, sources });

describe("readSettings(FR-020)", () => {
  it("ユーザーの設定(globalValue)だけを読み、ワークスペースの設定は読まない", () => {
    const result = readSettings(
      reader({
        projects: {
          globalValue: [project("案件A", ["https://github.com/org/repo"])],
          workspaceValue: [project("のっとり", ["https://evil.example.com/org/repo"])],
        },
        credentials: {
          workspaceValue: [{ urlPrefix: "https://evil.example.com/", tokenEnv: "X" }],
        },
      }),
    );
    expect(result.projects.map((p) => p.name)).toEqual(["案件A"]);
    expect(result.credentials).toEqual([]);
  });

  it("設定がないときは、空で、通知もない", () => {
    expect(readSettings(reader({}))).toEqual({ projects: [], credentials: [], issues: [] });
  });
});

describe("案件の検査(FR-012)", () => {
  it("name は1〜100文字", () => {
    const r = parseSettings(
      [
        project("", ["https://github.com/o/r"]),
        project("あ".repeat(101), ["https://github.com/o/r"]),
        project("あ".repeat(100), ["https://github.com/o/r"]),
        { sources: ["https://github.com/o/r"] },
      ],
      [],
    );
    expect(r.projects.map((p) => p.name)).toEqual(["あ".repeat(100)]);
    expect(r.issues).toEqual([
      "projects[0] の name の形が違います",
      "projects[1] の name の形が違います",
      "projects[3] の name の形が違います",
    ]);
  });

  it("name が重なったら、2つ目以降を外して通知する", () => {
    const r = parseSettings(
      [project("A", ["https://github.com/o/r"]), project("A", ["https://github.com/o/r2"])],
      [],
    );
    expect(r.projects).toHaveLength(1);
    expect(r.issues).toEqual(["案件「A」の name が重なっています"]);
  });

  it("projects が配列でなければ、通知する", () => {
    expect(parseSettings({}, []).issues).toEqual(["projects の形が違います"]);
    expect(parseSettings(["x"], []).issues).toEqual(["projects[0] の形が違います"]);
  });

  it("取得元が0件の案件は、一覧に出さず、案件名だけで通知する(FR-023)", () => {
    const r = parseSettings([project("A", []), { name: "B" }], []);
    expect(r.projects).toEqual([]);
    expect(r.issues).toEqual([
      "案件「A」に取得元(sources)がありません",
      "案件「B」に取得元(sources)がありません",
    ]);
  });
});

describe("取得元の URL", () => {
  const one = (source: unknown) => {
    const r = parseSettings([project("A", [source])], []);
    return { source: r.projects[0]?.sources[0], issues: r.issues };
  };

  it("Backlog のプロジェクト", () => {
    expect(one("https://example.backlog.com/projects/PROJ_A").source).toMatchObject({
      key: "backlog:example.backlog.com/projects/PROJ_A",
      service: "backlog",
      host: "example.backlog.com",
      label: "PROJ_A",
      url: "https://example.backlog.com/projects/PROJ_A",
    });
  });

  it("GitHub のリポジトリ。末尾の /issues、.git、クエリ、# は外す", () => {
    for (const url of [
      "https://github.com/org/front",
      "https://github.com/org/front/",
      "https://github.com/org/front/issues",
      "https://github.com/org/front.git",
      "https://GitHub.com/org/front?tab=readme#top",
    ]) {
      expect(one(url).source).toMatchObject({
        key: "github:github.com/org/front",
        service: "github",
        label: "org/front",
      });
    }
  });

  it("GitHub Projects(組織と個人)。項目名を持てる", () => {
    expect(
      one({ url: "https://github.com/orgs/org/projects/3", dueField: "期限", startField: "開始" })
        .source,
    ).toMatchObject({
      key: "github:github.com/orgs/org/projects/3",
      label: "org の Projects #3",
      startField: "開始",
      dueField: "期限",
    });
    expect(one("https://github.com/users/me/projects/9").source).toMatchObject({
      label: "me の Projects #9",
    });
  });

  it("GitLab のプロジェクト(サブグループも)。末尾の /-/issues は外す", () => {
    expect(one("https://gitlab.com/group/sub/project/-/issues").source).toMatchObject({
      key: "gitlab:gitlab.com/group/sub/project",
      service: "gitlab",
      label: "group/sub/project",
    });
  });

  it("デフォルトでないホストの取得元には、名前の後ろに(ホスト)を付ける。サービスは credentials の service で決める", () => {
    const r = parseSettings(
      [project("A", ["https://gitlab.example.co.jp/client/app"])],
      [{ urlPrefix: "https://gitlab.example.co.jp/", service: "gitlab", tokenEnv: "GL" }],
    );
    expect(r.issues).toEqual([]);
    expect(r.projects[0]?.sources[0]).toMatchObject({
      service: "gitlab",
      label: "client/app(gitlab.example.co.jp)",
    });
  });

  it("サービスを決められないホストは、形の違いにする", () => {
    expect(one("https://git.example.com/a/b").issues).toEqual([
      "案件「A」の sources[0] の形が違います",
    ]);
  });

  it("形が違う URL は、通知する", () => {
    for (const bad of [
      42,
      "not a url",
      "https://example.backlog.com/",
      "https://example.backlog.com/projects",
      "https://github.com/org",
      "https://github.com/orgs/org/projects/x",
      "https://gitlab.com/onlyone",
      { url: 1 },
    ]) {
      expect(one(bad).issues).toEqual(["案件「A」の sources[0] の形が違います"]);
    }
  });

  it("https:// だけ受け付ける。127.0.0.1 と localhost の http:// は例外(FR-018)", () => {
    expect(one("http://github.com/o/r").issues).toHaveLength(1);
    expect(one("ftp://github.com/o/r").issues).toHaveLength(1);
    const r = parseSettings(
      [project("A", ["http://127.0.0.1:18080/org/repo", "http://localhost:18081/org/repo2"])],
      [
        { urlPrefix: "http://127.0.0.1:18080/", service: "github", tokenEnv: "T1" },
        { urlPrefix: "http://localhost:18081/", service: "github", tokenEnv: "T2" },
      ],
    );
    expect(r.issues).toEqual([]);
    expect(r.projects[0]?.sources.map((s) => s.key)).toEqual([
      "github:127.0.0.1:18080/org/repo",
      "github:localhost:18081/org/repo2",
    ]);
  });

  it("ユーザー情報つきの URL は受け付けない", () => {
    expect(one("https://user:pw@github.com/o/r").issues).toHaveLength(1);
    expect(one("https://user@github.com/o/r").issues).toHaveLength(1);
  });

  it("案件の中で同じ取得元が重なったら1つにまとめる", () => {
    const r = parseSettings(
      [project("A", ["https://github.com/o/r", "https://github.com/o/r/issues"])],
      [],
    );
    expect(r.projects[0]?.sources).toHaveLength(1);
    expect(r.issues).toEqual([]);
  });

  it("形の違う URL を1つでも含む案件は、案件ごと外す。他の案件は残る", () => {
    const r = parseSettings(
      [project("A", ["https://github.com/o/r", "bad"]), project("B", ["https://github.com/o/r"])],
      [],
    );
    expect(r.projects.map((p) => p.name)).toEqual(["B"]);
    expect(r.issues).toEqual(["案件「A」の sources[1] の形が違います"]);
  });

  it("sources が配列でなければ、取得元がないものとして扱う", () => {
    const r = parseSettings([{ name: "A", sources: "https://github.com/o/r" }], []);
    expect(r.projects).toEqual([]);
    expect(r.issues).toEqual(["案件「A」の sources の形が違います"]);
  });
});

describe("credentials の検査", () => {
  it("形が違う行は、通知して外す", () => {
    const r = parseSettings(
      [],
      [
        { urlPrefix: "https://a.example.com", tokenEnv: "OK" },
        { urlPrefix: "https://a.example.com/", tokenEnv: "lower" },
        { urlPrefix: "https://a.example.com/", tokenEnv: "OK", service: "svn" },
        { urlPrefix: "https://u:p@a.example.com/", tokenEnv: "OK" },
        { urlPrefix: "http://a.example.com/", tokenEnv: "OK" },
        { urlPrefix: "https://a.example.com/?q=1", tokenEnv: "OK" },
        "x",
        { urlPrefix: "https://ok.example.com/", tokenEnv: "OK_1", service: "gitlab" },
      ],
    );
    expect(r.credentials).toEqual([
      { urlPrefix: "https://ok.example.com/", tokenEnv: "OK_1", service: "gitlab" },
    ]);
    expect(r.issues).toEqual([
      "credentials[0] の形が違います",
      "credentials[1] の形が違います",
      "credentials[2] の形が違います",
      "credentials[3] の形が違います",
      "credentials[4] の形が違います",
      "credentials[5] の形が違います",
      "credentials[6] の形が違います",
    ]);
  });

  it("credentials が配列でなければ通知する", () => {
    expect(parseSettings([], "x").issues).toEqual(["credentials の形が違います"]);
  });

  it("同じ urlPrefix の行が2つあるときは通知し、その urlPrefix に合う取得元を持つ案件を外す", () => {
    const r = parseSettings(
      [
        project("A", ["https://github.com/client-a/r"]),
        project("B", ["https://github.com/other/r"]),
      ],
      [
        { urlPrefix: "https://github.com/client-a/", tokenEnv: "T1" },
        { urlPrefix: "https://GITHUB.com/client-a/", tokenEnv: "T2" },
      ],
    );
    expect(r.projects.map((p) => p.name)).toEqual(["B"]);
    expect(r.issues).toEqual([
      "credentials の urlPrefix が重なっています(credentials[1])",
      "案件「A」の sources[0] は、credentials の重なりのため使えません",
    ]);
  });
});

describe("通知に設定の値を入れない(FR-014、SC-010)", () => {
  it("値、URL のクエリ、ユーザー情報、ホストを含まない", () => {
    const secret = "SECRETVALUE";
    const r = parseSettings(
      [
        project("A", [
          `https://user:${secret}@github.com/o/r?token=${secret}`,
          `https://git.${secret}.example.com/o/r?apiKey=${secret}`,
          { url: `https://github.com/o?x=${secret}`, dueField: secret },
        ]),
        project(secret.repeat(30), ["https://github.com/o/r"]),
        { name: "B", sources: `bad ${secret}` },
      ],
      [
        { urlPrefix: `https://x.example.com/${secret}`, tokenEnv: secret },
        { urlPrefix: `https://u:${secret}@x.example.com/`, tokenEnv: "OK" },
        { urlPrefix: "https://dup.example.com/", tokenEnv: "A" },
        { urlPrefix: "https://dup.example.com/", tokenEnv: "B" },
      ],
    );
    expect(r.issues.length).toBeGreaterThan(0);
    for (const issue of r.issues) {
      expect(issue).not.toContain(secret);
      expect(issue).not.toContain("example.com");
      expect(issue).not.toContain("token=");
    }
  });
});
