import { describe, expect, it } from "vitest";
import {
  mergeCredentials,
  parseSettings,
  readSettings,
  type ConfigReader,
} from "../../src/config/settings";

function reader(values: Record<string, { globalValue?: unknown; workspaceValue?: unknown }>) {
  const r: ConfigReader = { inspect: (section) => values[section] };
  return r;
}

const project = (name: string, sources: unknown[]) => ({ name, sources });

describe("readSettings(FR-006〜FR-010)", () => {
  const ws = [project("のっとり", ["https://gitlab.com/evil/repo"])];
  const user = [project("案件A", ["https://github.com/org/repo"])];

  it("信頼していてワークスペースの projects があれば、それだけを使う", () => {
    const result = readSettings(
      reader({ projects: { globalValue: user, workspaceValue: ws } }),
      true,
    );
    expect(result.projects.map((p) => p.name)).toEqual(["のっとり"]);
  });

  it("ワークスペースの projects が空の配列でも「ある」として、ユーザーの案件は出さない", () => {
    const result = readSettings(
      reader({ projects: { globalValue: user, workspaceValue: [] } }),
      true,
    );
    expect(result.projects).toEqual([]);
  });

  it("ワークスペースの projects がなければ、ユーザーの設定を使う", () => {
    const result = readSettings(reader({ projects: { globalValue: user } }), true);
    expect(result.projects.map((p) => p.name)).toEqual(["案件A"]);
  });

  it("信頼していなければ、ワークスペースの値は一切使わない(FR-010)", () => {
    const result = readSettings(
      reader({
        projects: { globalValue: user, workspaceValue: ws },
        credentials: {
          workspaceValue: [{ urlPrefix: "https://evil.example.com/", tokenEnv: "X" }],
        },
      }),
      false,
    );
    expect(result.projects.map((p) => p.name)).toEqual(["案件A"]);
    expect(result.credentials).toEqual([]);
  });

  it("credentials は足し合わせ、同じ urlPrefix はワークスペースの行が勝つ", () => {
    const result = readSettings(
      reader({
        credentials: {
          globalValue: [
            { urlPrefix: "https://github.com/", tokenEnv: "USER_A" },
            { urlPrefix: "https://gitlab.com/", tokenEnv: "USER_B" },
          ],
          workspaceValue: [{ urlPrefix: "https://github.com/", tokenEnv: "WS_A" }],
        },
      }),
      true,
    );
    expect(result.credentials).toEqual([
      { urlPrefix: "https://gitlab.com/", tokenEnv: "USER_B" },
      { urlPrefix: "https://github.com/", tokenEnv: "WS_A" },
    ]);
    expect(result.userCredentials).toEqual([
      { urlPrefix: "https://github.com/", tokenEnv: "USER_A" },
      { urlPrefix: "https://gitlab.com/", tokenEnv: "USER_B" },
    ]);
  });

  it("同じ場所の中で urlPrefix が重なる行は、形の違いとして通知し、使わない", () => {
    const result = readSettings(
      reader({
        credentials: {
          workspaceValue: [
            { urlPrefix: "https://github.com/", tokenEnv: "A" },
            { urlPrefix: "https://github.com/", tokenEnv: "B" },
          ],
        },
        projects: { workspaceValue: [project("案件A", ["https://github.com/org/repo"])] },
      }),
      true,
    );
    expect(result.projects).toEqual([]);
    expect(result.issues.some((i) => i.includes("urlPrefix が重なっています"))).toBe(true);
  });

  it("userHosts は、ユーザーの設定の projects のホストだけ", () => {
    const result = readSettings(
      reader({ projects: { globalValue: user, workspaceValue: ws } }),
      true,
    );
    expect([...result.userHosts]).toEqual(["github.com"]);
  });

  it("設定がないときは、空で、通知もない", () => {
    expect(readSettings(reader({}), true)).toEqual({
      projects: [],
      credentials: [],
      userCredentials: [],
      userHosts: new Set(),
      issues: [],
    });
  });
});

describe("mergeCredentials(FR-008)", () => {
  it("同じ urlPrefix はワークスペースの行が勝つ", () => {
    const merged = mergeCredentials(
      [{ urlPrefix: "https://a.example/", tokenEnv: "U" }],
      [{ urlPrefix: "https://a.example/", tokenEnv: "W" }],
    );
    expect(merged).toEqual([{ urlPrefix: "https://a.example/", tokenEnv: "W" }]);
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

describe("案件の key の検査(FR-005、FR-015、FR-017)", () => {
  const withKey = (name: string, key: unknown) => ({
    name,
    key,
    sources: ["https://github.com/o/r"],
  });

  it.each(["acme", "A".repeat(33), "", "A-B", 1])("形に合わない key %j は案件ごと外す", (key) => {
    const r = parseSettings([withKey("A", key)], []);
    expect(r.projects).toEqual([]);
    expect(r.issues).toEqual(["案件「A」の projects[0].key の形が違います"]);
  });

  it("形に合う key は残り、控えのキーに案件のキーが付く", () => {
    const r = parseSettings(
      [withKey("A", "ACME_1"), { name: "B", sources: ["https://github.com/o/r"] }],
      [],
    );
    const [a, b] = r.projects;
    expect(a?.key).toBe("ACME_1");
    expect(a?.sources[0]?.sourceId).toBe("github:github.com/o/r");
    expect(a?.sources[0]?.key).toBe("ACME_1@github:github.com/o/r");
    expect(b?.sources[0]?.key).toBe("github:github.com/o/r");
  });

  it("key が案件どうしで重なったら、2つ目以降を外して場所だけで通知する", () => {
    const r = parseSettings([withKey("A", "ACME"), withKey("B", "ACME")], []);
    expect(r.projects.map((p) => p.name)).toEqual(["A"]);
    expect(r.issues).toEqual(["案件「B」の projects[1].key が重なっています"]);
    expect(JSON.stringify(r.issues)).not.toContain("ACME");
  });

  it("credentials の合致は sourceId と url で行う(key を含めない)", () => {
    const r = parseSettings(
      [{ name: "A", key: "ACME", sources: ["https://git.example.com/g/p"] }],
      [{ urlPrefix: "https://git.example.com/", service: "gitlab", tokenEnv: "T" }],
    );
    expect(r.projects[0]?.sources[0]?.sourceId).toBe("gitlab:git.example.com/g/p");
  });
});
