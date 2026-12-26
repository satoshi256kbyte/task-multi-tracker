import { describe, expect, it } from "vitest";
import { draftFromSettings, draftToSettings, validateDraft } from "../../src/config/settings-draft";
import type { SettingsDraft } from "../../src/core/settings-messages";

const empty: SettingsDraft = { projects: [], credentials: [], members: [] };
const src = (url: string, startField = "", dueField = "", csv = "") => ({
  url,
  startField,
  dueField,
  csv,
});
const BACKLOG = "https://example.backlog.com/projects/DEMO";
const project = (name: string, key = "", sources = [src("https://github.com/o/r")]) => ({
  name,
  key,
  sources,
});
const cred = (urlPrefix: string, tokenEnv: string, service = "") => ({
  urlPrefix,
  service,
  tokenEnv,
});

function issues(draft: Partial<SettingsDraft>) {
  return validateDraft({ ...empty, ...draft }).map((i) => `${i.path}:${i.kind}`);
}

describe("validateDraft(FR-003、FR-005、FR-010〜FR-012、FR-023)", () => {
  it("正しい下書きは違いなし", () => {
    expect(
      issues({
        projects: [project("A", "KEY_A")],
        credentials: [cred("https://github.com/", "GITHUB_TOKEN")],
        members: [{ name: "山田", accounts: ["yamada"] }],
      }),
    ).toEqual([]);
  });

  it("shape: 文字列でない項目と配列でない項目", () => {
    const bad = { projects: [{ name: 1, key: "", sources: [] }] } as unknown as SettingsDraft;
    expect(validateDraft({ ...empty, ...bad }).map((i) => i.kind)).toContain("shape");
    const bad2 = { members: [null] } as unknown as SettingsDraft;
    expect(validateDraft({ ...empty, ...bad2 })).toEqual([{ path: "members[0]", kind: "shape" }]);
  });

  it("name-length", () => {
    expect(issues({ projects: [project("")] })).toEqual(["projects[0].name:name-length"]);
    expect(issues({ projects: [project("a".repeat(101))] })).toEqual([
      "projects[0].name:name-length",
    ]);
    expect(issues({ members: [{ name: "", accounts: ["a"] }] })).toEqual([
      "members[0].name:name-length",
    ]);
  });

  it("name-duplicate(案件と担当者)", () => {
    expect(issues({ projects: [project("A"), project("A")] })).toEqual([
      "projects[1].name:name-duplicate",
    ]);
    expect(
      issues({
        members: [
          { name: "山田", accounts: ["a"] },
          { name: "山田", accounts: ["b"] },
        ],
      }),
    ).toEqual(["members[1].name:name-duplicate"]);
  });

  it("key-format と key-duplicate", () => {
    expect(issues({ projects: [project("A", "abc")] })).toEqual(["projects[0].key:key-format"]);
    expect(issues({ projects: [project("A", "K"), project("B", "K")] })).toEqual([
      "projects[1].key:key-duplicate",
    ]);
  });

  it("sources-empty", () => {
    expect(issues({ projects: [project("A", "", [])] })).toEqual([
      "projects[0].sources:sources-empty",
    ]);
  });

  it("url-shape(場所は projects[1].sources[0] の形)", () => {
    expect(
      issues({
        projects: [project("A"), project("B", "", [src("http://github.com/o/r")])],
      }),
    ).toEqual(["projects[1].sources[0]:url-shape"]);
    expect(issues({ projects: [project("A", "", [src("https://u:p@github.com/o/r")])] })).toEqual([
      "projects[0].sources[0]:url-shape",
    ]);
    expect(issues({ projects: [project("A", "", [src("https://github.com/o")])] })).toEqual([
      "projects[0].sources[0]:url-shape",
    ]);
  });

  it("service-required と、割り当てのサービスで解決できる場合", () => {
    const p = { projects: [project("A", "", [src("https://git.example.com/g/p")])] };
    expect(issues(p)).toEqual(["projects[0].sources[0]:service-required"]);
    expect(
      issues({ ...p, credentials: [cred("https://git.example.com/", "T", "gitlab")] }),
    ).toEqual([]);
  });

  it("フォルダーに保存するとき、サービスはユーザーの設定の割り当ても足し合わせて決める(FR-026)", () => {
    const draft = { ...empty, projects: [project("A", "", [src("http://127.0.0.1:18081/org/r")])] };
    expect(validateDraft(draft).map((i) => i.kind)).toEqual(["service-required"]);
    const user = [
      { urlPrefix: "http://127.0.0.1:18081/", service: "github" as const, tokenEnv: "T" },
    ];
    expect(validateDraft(draft, user)).toEqual([]);
  });

  it("csv-place: Backlog の URL の絶対パスと ~/ の .csv は使える(docs/データ構造.md)", () => {
    expect(
      issues({
        projects: [
          project("A", "", [
            src(BACKLOG, "", "", "/data/issues.csv"),
            src("https://example.backlog.com/projects/HOME", "", "", "~/x/issues.CSV"),
          ]),
        ],
      }),
    ).toEqual([]);
  });

  it("csv-place: Backlog 以外の URL、末尾が .csv でない、ユーザーの設定の相対パス(場所は .csv)", () => {
    expect(
      issues({
        projects: [
          project("A", "", [
            src("https://github.com/o/r", "", "", "/data/issues.csv"),
            src(BACKLOG, "", "", "/data/issues.txt"),
            src("https://example.backlog.com/projects/REL", "", "", "data/issues.csv"),
          ]),
        ],
      }),
    ).toEqual([
      "projects[0].sources[0].csv:csv-place",
      "projects[0].sources[1].csv:csv-place",
      "projects[0].sources[2].csv:csv-place",
    ]);
  });

  it("csv-place: フォルダーに保存するときは、フォルダーの中の相対パスを使える。外へ出る相対パスは断る", () => {
    const draft = (csv: string) => ({
      ...empty,
      projects: [project("A", "", [src(BACKLOG, "", "", csv)])],
    });
    const folder = { origin: "workspace" as const, home: "/home/u", workspaceFolder: "/work/repo" };
    expect(validateDraft(draft("data/issues.csv"), [], folder)).toEqual([]);
    expect(validateDraft(draft("../out.csv"), [], folder)).toEqual([
      { path: "projects[0].sources[0].csv", kind: "csv-place" },
    ]);
  });

  it("csv-place の理由に、CSV の場所が入らない", () => {
    const found = validateDraft({
      ...empty,
      projects: [project("A", "", [src(BACKLOG, "", "", "/secret/place.txt")])],
    });
    expect(JSON.stringify(found)).not.toContain("secret");
  });

  it("service-unknown", () => {
    expect(issues({ credentials: [cred("https://github.com/", "T", "svn")] })).toEqual([
      "credentials[0].service:service-unknown",
    ]);
  });

  it("prefix-format と prefix-duplicate", () => {
    expect(issues({ credentials: [cred("https://github.com", "T")] })).toEqual([
      "credentials[0].urlPrefix:prefix-format",
    ]);
    expect(
      issues({ credentials: [cred("https://github.com/", "A"), cred("https://github.com/", "B")] }),
    ).toEqual(["credentials[1].urlPrefix:prefix-duplicate"]);
  });

  it("env-format", () => {
    expect(issues({ credentials: [cred("https://github.com/", "abc")] })).toEqual([
      "credentials[0].tokenEnv:env-format",
    ]);
  });

  it("accounts-empty と account-blank", () => {
    expect(issues({ members: [{ name: "a", accounts: [] }] })).toEqual([
      "members[0].accounts:accounts-empty",
    ]);
    expect(issues({ members: [{ name: "a", accounts: ["x", "  "] }] })).toEqual([
      "members[0].accounts[1]:account-blank",
    ]);
  });

  it("足しただけの空の行は、必須の項目が空の間違いになる", () => {
    expect(
      issues({
        projects: [{ name: "", key: "", sources: [src("")] }],
        credentials: [cred("", "")],
        members: [{ name: "", accounts: [] }],
      }),
    ).toEqual([
      "projects[0].name:name-length",
      "projects[0].sources[0]:url-shape",
      "credentials[0].urlPrefix:prefix-format",
      "credentials[0].tokenEnv:env-format",
      "members[0].name:name-length",
      "members[0].accounts:accounts-empty",
    ]);
  });

  it("理由に値、URL のクエリ、ユーザー情報が入らない", () => {
    const text = JSON.stringify(
      validateDraft({
        ...empty,
        projects: [
          project("秘密の名前", "bad", [src("https://user:pw@github.com/o?token=SECRET")]),
        ],
        credentials: [cred("https://x.example/?q=SECRET", "secret_env", "svn")],
      }),
    );
    for (const word of ["SECRET", "pw", "user", "秘密の名前", "secret_env", "svn"]) {
      expect(text).not.toContain(word);
    }
  });
});

describe("draftToSettings(FR-003、FR-010)", () => {
  it("空の項目を省き、取得元は URL の文字列かオブジェクトにする", () => {
    expect(
      draftToSettings({
        projects: [
          project("A", "K", [
            src("https://github.com/o/r"),
            src("https://github.com/orgs/o/projects/1", "開始", ""),
          ]),
          project("B"),
        ],
        credentials: [cred("https://github.com/", "T"), cred("https://g.example/", "U", "gitlab")],
        members: [{ name: "山田", accounts: ["y"] }],
      }),
    ).toEqual({
      projects: [
        {
          name: "A",
          key: "K",
          sources: [
            "https://github.com/o/r",
            { url: "https://github.com/orgs/o/projects/1", startField: "開始" },
          ],
        },
        { name: "B", sources: ["https://github.com/o/r"] },
      ],
      credentials: [
        { urlPrefix: "https://github.com/", tokenEnv: "T" },
        { urlPrefix: "https://g.example/", tokenEnv: "U", service: "gitlab" },
      ],
      members: [{ name: "山田", accounts: ["y"] }],
    });
  });

  it("dueField だけでもオブジェクトにする。URL は書き換えない", () => {
    const out = draftToSettings({
      ...empty,
      projects: [project("A", "", [src("https://github.com/orgs/o/projects/1/", "", "期限")])],
    });
    expect(out.projects).toEqual([
      { name: "A", sources: [{ url: "https://github.com/orgs/o/projects/1/", dueField: "期限" }] },
    ]);
  });

  it("csv はオブジェクトに入れて書き戻す(画面を通しても消えない)", () => {
    const out = draftToSettings({
      ...empty,
      projects: [project("A", "", [src(BACKLOG, "", "", "~/issues.csv")])],
    });
    expect(out.projects).toEqual([{ name: "A", sources: [{ url: BACKLOG, csv: "~/issues.csv" }] }]);
  });

  it("中身が空の設定は undefined", () => {
    expect(draftToSettings(empty)).toEqual({
      projects: undefined,
      credentials: undefined,
      members: undefined,
    });
  });
});

describe("draftFromSettings(FR-003、FR-010、FR-025、FR-028)", () => {
  it("正しい設定を行にする。値がない設定は空の表", () => {
    const out = draftFromSettings({
      projects: [
        {
          name: "A",
          key: "K",
          sources: ["https://github.com/o/r", { url: "https://x/", dueField: "d" }],
        },
      ],
      credentials: undefined,
      members: [{ name: "山田", accounts: ["y"] }],
    });
    expect(out.draft).toEqual({
      projects: [
        {
          name: "A",
          key: "K",
          sources: [src("https://github.com/o/r"), src("https://x/", "", "d")],
        },
      ],
      credentials: [],
      members: [{ name: "山田", accounts: ["y"] }],
    });
    expect(out.shapeNotice).toEqual([]);
    expect(out.oversize).toBe(false);
  });

  it("取得元の csv を読み、読み直して書いても同じ値になる", () => {
    const raw = {
      projects: [{ name: "A", sources: [{ url: BACKLOG, csv: "/data/issues.csv" }] }],
      credentials: undefined,
      members: undefined,
    };
    const out = draftFromSettings(raw);
    expect(out.draft.projects[0]?.sources).toEqual([src(BACKLOG, "", "", "/data/issues.csv")]);
    expect(out.loadIssues).toEqual([]);
    expect(draftToSettings(out.draft).projects).toEqual(raw.projects);
  });

  it("形の違う行は捨てず、文字列でない項目は JSON.stringify して場所と違いを返す", () => {
    const out = draftFromSettings({
      projects: [{ name: 123, sources: [{ url: "https://github.com/o/r" }] }, "x"],
      credentials: [{ urlPrefix: "https://github.com/", tokenEnv: ["A"] }],
      members: [{ name: "a", accounts: ["x", 5] }],
    });
    expect(out.draft.projects[0]).toEqual({
      name: "123",
      key: "",
      sources: [src("https://github.com/o/r")],
    });
    expect(out.draft.projects[1]).toEqual({ name: "", key: "", sources: [] });
    expect(out.draft.credentials[0]?.tokenEnv).toBe('["A"]');
    expect(out.draft.members[0]?.accounts).toEqual(["x", "5"]);
    const got = out.loadIssues.map((i) => `${i.path}:${i.kind}`);
    expect(got).toContain("projects[0].name:shape");
    expect(got).toContain("projects[1]:shape");
    expect(got).toContain("credentials[0].tokenEnv:shape");
    expect(got).toContain("members[0].accounts[1]:shape");
  });

  it("URL のクエリとユーザー情報は、形の違う行だけ *** にする", () => {
    const out = draftFromSettings({
      projects: [
        {
          name: "A",
          sources: ["https://user:pw@github.com/o/r?token=SECRET", "https://github.com/o/ok?x=1"],
        },
      ],
      credentials: [{ urlPrefix: "http://x.example/?k=SECRET", tokenEnv: "T" }],
      members: [],
    });
    const text = JSON.stringify(out.draft);
    expect(text).not.toContain("SECRET");
    expect(text).not.toContain("pw");
    expect(out.draft.projects[0]?.sources[0]?.url).toBe("https://***@github.com/o/r?***");
    expect(out.draft.projects[0]?.sources[1]?.url).toBe("https://github.com/o/ok?x=1");
  });

  it("配列でない設定は空の表と shapeNotice", () => {
    const out = draftFromSettings({ projects: "x", credentials: {}, members: 1 });
    expect(out.draft).toEqual(empty);
    expect(out.shapeNotice).toEqual(["projects", "credentials", "members"]);
  });

  it("上限を超えたら oversize で表に出さない", () => {
    const members = Array.from({ length: 1001 }, (_, i) => ({ name: String(i), accounts: ["a"] }));
    const out = draftFromSettings({ projects: [project("A")], credentials: [], members });
    expect(out.oversize).toBe(true);
    expect(out.draft).toEqual(empty);
  });
});
