import { describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { SettingsController } from "../../src/extension/settings-controller";
import type { SettingsPorts } from "../../src/extension/settings-controller";
import type { ExtensionToSettings } from "../../src/core/settings-messages";
import { useMsw } from "../helpers/msw";

const server = useMsw();

function makePorts(over: Partial<SettingsPorts> = {}) {
  const sent: ExtensionToSettings[] = [];
  const ports: SettingsPorts = {
    read: () => ({ projects: undefined, credentials: undefined, members: undefined }),
    write: vi.fn(() => Promise.resolve()),
    hasValue: () => false,
    folder: () => ({ hasFolder: true, trusted: true }),
    notify: vi.fn(),
    offer: vi.fn(() => Promise.resolve(false)),
    saved: vi.fn(),
    post: (m) => {
      sent.push(m);
    },
    ...over,
  };
  return { ports, sent };
}

describe("SettingsController の骨組み(research R-12)", () => {
  it("ready で settings を送る。通信しない", async () => {
    let calls = 0;
    server.use(
      http.all("*", () => {
        calls += 1;
        return HttpResponse.json({});
      }),
    );
    const { ports, sent } = makePorts();
    const controller = new SettingsController(ports);
    await controller.handle({ type: "ready" });
    expect(sent).toHaveLength(1);
    const message = sent[0];
    expect(message?.type).toBe("settings");
    if (message?.type === "settings") {
      expect(message.target).toBe("global");
      expect(message.draft).toEqual({ projects: [], credentials: [], members: [] });
    }
    expect(calls).toBe(0);
  });

  it("load で保存先を読み直して settings を送る", async () => {
    const read = vi.fn((target: "global" | "workspace") => ({
      projects:
        target === "workspace" ? [{ name: "W", sources: ["https://github.com/o/r"] }] : undefined,
      credentials: undefined,
      members: undefined,
    }));
    const { ports, sent } = makePorts({ read });
    const controller = new SettingsController(ports);
    await controller.handle({ type: "load", target: "workspace" });
    expect(read).toHaveBeenCalledWith("workspace");
    const message = sent[0];
    expect(message?.type === "settings" && message.draft.projects[0]?.name).toBe("W");
  });
});

const draftOf = (name: string) => ({
  projects: [
    {
      name,
      key: "",
      sources: [{ url: "https://github.com/o/r", startField: "", dueField: "", csv: "" }],
    },
  ],
  credentials: [],
  members: [],
});

describe("save(T020、research R-09)", () => {
  it("projects、credentials、members の順に1つずつ書き、空は undefined、通信しない", async () => {
    let calls = 0;
    server.use(
      http.all("*", () => {
        calls += 1;
        return HttpResponse.json({});
      }),
    );
    const order: string[] = [];
    const write = vi.fn((target: string, name: string, value: unknown) => {
      order.push(`${target}:${name}:${value === undefined ? "undef" : "set"}`);
      return Promise.resolve();
    });
    const { ports, sent } = makePorts({ write });
    const controller = new SettingsController(ports);
    await controller.handle({ type: "save", target: "global", draft: draftOf("A") });
    expect(order).toEqual([
      "global:projects:set",
      "global:credentials:undef",
      "global:members:undef",
    ]);
    const result = sent.find((m) => m.type === "saveResult");
    expect(result).toMatchObject({ ok: true, issues: [], failed: false });
    expect(ports.saved).toHaveBeenCalledTimes(1);
    expect(calls).toBe(0);
  });

  it("対応表だけが空のとき members を undefined で消し、ほかの2つは書く(T042)", async () => {
    const order: string[] = [];
    const write = vi.fn((target: string, name: string, value: unknown) => {
      order.push(`${name}:${value === undefined ? "undef" : "set"}`);
      return Promise.resolve();
    });
    const { ports } = makePorts({ write });
    const draft = {
      projects: [
        {
          name: "A",
          key: "",
          sources: [{ url: "https://github.com/o/r", startField: "", dueField: "", csv: "" }],
        },
      ],
      credentials: [{ urlPrefix: "https://github.com/", service: "github", tokenEnv: "GH_TOKEN" }],
      members: [],
    };
    await new SettingsController(ports).handle({ type: "save", target: "global", draft });
    expect(order).toEqual(["projects:set", "credentials:set", "members:undef"]);
  });

  it("検査で断られたら何も書かない", async () => {
    const { ports, sent } = makePorts();
    const controller = new SettingsController(ports);
    const bad = draftOf("");
    await controller.handle({ type: "save", target: "global", draft: bad });
    expect(ports.write).not.toHaveBeenCalled();
    expect(ports.saved).not.toHaveBeenCalled();
    const result = sent.find((m) => m.type === "saveResult");
    expect(result?.type === "saveResult" && result.ok).toBe(false);
  });

  it("選ばなかった保存先は書かない", async () => {
    const write = vi.fn(() => Promise.resolve());
    const { ports } = makePorts({ write });
    const controller = new SettingsController(ports);
    await controller.handle({ type: "save", target: "workspace", draft: draftOf("A") });
    for (const call of write.mock.calls as unknown[][]) expect(call[0]).toBe("workspace");
  });
});

describe("閉じたあと(T022、FR-019)", () => {
  it("下書きが保存済みと違えば知らせ、開き直すで下書きを戻す", async () => {
    const offer = vi.fn(() => Promise.resolve(true));
    const reopen = vi.fn();
    const { ports } = makePorts({ offer, reopen });
    const controller = new SettingsController(ports);
    await controller.handle({ type: "draft", target: "global", draft: draftOf("A") });
    await controller.closed();
    expect(offer).toHaveBeenCalledWith("保存していない設定の変更がありました", "開き直す");
    expect(reopen).toHaveBeenCalledWith("global", draftOf("A"));
  });

  it("開き直さないときは何もしない", async () => {
    const reopen = vi.fn();
    const { ports } = makePorts({ reopen });
    const controller = new SettingsController(ports);
    await controller.handle({ type: "draft", target: "global", draft: draftOf("A") });
    await controller.closed();
    expect(reopen).not.toHaveBeenCalled();
  });

  it("下書きが同じ、または保存成功で消えていれば知らせない", async () => {
    const { ports } = makePorts();
    const controller = new SettingsController(ports);
    await controller.handle({ type: "draft", target: "global", draft: draftOf("A") });
    await controller.handle({ type: "save", target: "global", draft: draftOf("A") });
    await controller.closed();
    const empty = makePorts();
    const other = new SettingsController(empty.ports);
    await other.handle({
      type: "draft",
      target: "global",
      draft: { projects: [], credentials: [], members: [] },
    });
    await other.closed();
    expect(ports.offer).not.toHaveBeenCalled();
    expect(empty.ports.offer).not.toHaveBeenCalled();
  });
});

describe("保存の断り方(T026、FR-008、FR-011、FR-012、FR-022)", () => {
  it("断られたとき issues を返し、何も書かない。案件だけが間違いでも3つとも書かない", async () => {
    const { ports, sent } = makePorts();
    const controller = new SettingsController(ports);
    const draft = {
      ...draftOf(""),
      credentials: [{ urlPrefix: "https://github.com/", service: "github", tokenEnv: "GH_TOKEN" }],
      members: [{ name: "M", accounts: ["a"] }],
    };
    await controller.handle({ type: "save", target: "global", draft });
    expect(ports.write).not.toHaveBeenCalled();
    const result = sent.find((m) => m.type === "saveResult");
    expect(result).toMatchObject({ ok: false, written: [], failed: false });
    expect(result?.type === "saveResult" && result.issues.length).toBeGreaterThan(0);
  });

  it("workspace は、保存の時点でフォルダーなし・信頼なしなら断って書かない", async () => {
    for (const folder of [
      { hasFolder: false, trusted: false },
      { hasFolder: true, trusted: false },
    ]) {
      const { ports, sent } = makePorts({ folder: () => folder });
      const controller = new SettingsController(ports);
      await controller.handle({ type: "save", target: "workspace", draft: draftOf("A") });
      expect(ports.write).not.toHaveBeenCalled();
      expect(sent.find((m) => m.type === "saveResult")).toMatchObject({ ok: false, written: [] });
    }
  });

  it("2つ目の書き込みが失敗したら written と failed を返し、巻き戻さず、例外の文を入れない", async () => {
    let n = 0;
    const write = vi.fn(() => {
      n += 1;
      return n === 2 ? Promise.reject(new Error("secret-path-detail")) : Promise.resolve();
    });
    const { ports, sent } = makePorts({ write });
    const controller = new SettingsController(ports);
    await controller.handle({ type: "save", target: "global", draft: draftOf("A") });
    expect(write).toHaveBeenCalledTimes(2);
    const result = sent.find((m) => m.type === "saveResult");
    expect(result).toMatchObject({ ok: false, written: ["projects"], failed: true });
    expect(JSON.stringify(result)).not.toContain("secret-path-detail");
  });
});

describe("presence(T031、FR-013、FR-014、SC-003)", () => {
  const raw = {
    projects: [{ name: "A", key: "k1", sources: ["https://github.com/o/r"] }],
    credentials: [{ urlPrefix: "https://github.com/", service: "github", tokenEnv: "GH_TOKEN" }],
    members: undefined,
  };
  const settingsOf = (sent: ExtensionToSettings[]) => {
    const m = sent.find((x) => x.type === "settings");
    if (m?.type !== "settings") throw new Error("settings がありません");
    return m;
  };

  it("調べる名前は設定の名前と _<キー> 付きだけ。空の値は偽。値は送らない", async () => {
    const env: Record<string, string> = { GH_TOKEN: "super-secret-value", GH_TOKEN_k1: "" };
    const hasValue = vi.fn((name: string) => (env[name] ?? "") !== "");
    const { ports, sent } = makePorts({ read: () => raw, hasValue });
    await new SettingsController(ports).handle({ type: "ready" });
    const message = settingsOf(sent);
    expect(message.presence).toEqual({ GH_TOKEN: true, GH_TOKEN_k1: false });
    expect(message.presenceSkipped).toBe(false);
    expect(hasValue.mock.calls.map((c) => c[0]).sort()).toEqual(["GH_TOKEN", "GH_TOKEN_k1"]);
    expect(JSON.stringify(sent)).not.toContain("super-secret-value");
  });

  it("200件を超えたら1つも調べず presenceSkipped", async () => {
    const credentials = Array.from({ length: 201 }, (_, i) => ({
      urlPrefix: `https://h${String(i)}.example/`,
      service: "github",
      tokenEnv: `T_${String(i)}`,
    }));
    const hasValue = vi.fn(() => true);
    const { ports, sent } = makePorts({ read: () => ({ ...raw, credentials }), hasValue });
    await new SettingsController(ports).handle({ type: "ready" });
    const message = settingsOf(sent);
    expect(message.presence).toEqual({});
    expect(message.presenceSkipped).toBe(true);
    expect(hasValue).not.toHaveBeenCalled();
  });

  it("知らないメッセージ(名前の問い合わせ)は何も返さず、環境変数も読まない", async () => {
    const hasValue = vi.fn(() => true);
    const { ports, sent } = makePorts({ hasValue });
    await new SettingsController(ports).handle({
      type: "env",
      name: "AWS_SECRET_ACCESS_KEY",
    } as never);
    expect(sent).toHaveLength(0);
    expect(hasValue).not.toHaveBeenCalled();
  });
});

describe("保存先(T036、FR-007〜FR-009、FR-024、FR-026)", () => {
  const withProjects = { projects: [{ name: "W", sources: ["https://github.com/o/r"] }] };
  const empty = { projects: undefined, credentials: undefined, members: undefined };
  const readBy =
    (values: Partial<Record<"global" | "workspace", Record<string, unknown>>>) =>
    (target: "global" | "workspace") => ({ ...empty, ...values[target] });
  const first = (sent: ExtensionToSettings[]) => {
    const message = sent[0];
    if (message?.type !== "settings") throw new Error("settings ではない");
    return message;
  };

  it("初期値: フォルダーの設定に案件があれば workspace、なければ global", async () => {
    const a = makePorts({ read: readBy({ workspace: withProjects }) });
    await new SettingsController(a.ports).handle({ type: "ready" });
    expect(first(a.sent).target).toBe("workspace");
    const b = makePorts({ read: readBy({ global: withProjects }) });
    await new SettingsController(b.ports).handle({ type: "ready" });
    expect(first(b.sent).target).toBe("global");
  });

  it("no-folder と untrusted では workspace を選べず、load も読まない", async () => {
    for (const [folder, reason] of [
      [{ hasFolder: false, trusted: true }, "no-folder"],
      [{ hasFolder: true, trusted: false }, "untrusted"],
    ] as const) {
      const read = vi.fn(readBy({ workspace: withProjects }));
      const { ports, sent } = makePorts({ read, folder: () => folder });
      const controller = new SettingsController(ports);
      await controller.handle({ type: "ready" });
      expect(first(sent).target).toBe("global");
      expect(first(sent).targets.workspace).toBe(reason);
      await controller.handle({ type: "load", target: "workspace" });
      expect(sent).toHaveLength(1);
      expect(read).not.toHaveBeenCalledWith("workspace");
    }
  });

  it("load で保存先を読み直す", async () => {
    const read = vi.fn(readBy({ workspace: withProjects }));
    const { ports, sent } = makePorts({ read });
    const controller = new SettingsController(ports);
    await controller.handle({ type: "load", target: "workspace" });
    await controller.handle({ type: "load", target: "workspace" });
    expect(read.mock.calls.filter(([t]) => t === "workspace")).toHaveLength(2);
    expect(sent).toHaveLength(2);
  });

  it("other: もう一方の保存先に案件、対応表、割り当てがあるか", async () => {
    const other = {
      projects: withProjects.projects,
      members: [{ name: "A", accounts: ["a"] }],
      credentials: [{ urlPrefix: "https://github.com/", tokenEnv: "GH" }],
    };
    const a = makePorts({ read: readBy({ global: other }) });
    await new SettingsController(a.ports).handle({ type: "load", target: "workspace" });
    expect(first(a.sent).other).toEqual({ projects: true, members: true, credentials: true });
    const b = makePorts({ read: readBy({ workspace: withProjects }) });
    await new SettingsController(b.ports).handle({ type: "load", target: "global" });
    expect(first(b.sent).other).toEqual({ projects: true, members: false, credentials: false });
    const c = makePorts({ folder: () => ({ hasFolder: false, trusted: true }) });
    await new SettingsController(c.ports).handle({ type: "load", target: "global" });
    expect(first(c.sent).other).toEqual({ projects: false, members: false, credentials: false });
  });

  it("フォルダーへの保存の検査は、ユーザーの設定のトークンの割り当てを足し合わせる(FR-026)", async () => {
    const url = "http://127.0.0.1:18081/org/r";
    const { ports, sent } = makePorts({
      read: readBy({
        global: {
          credentials: [{ urlPrefix: "http://127.0.0.1:18081/", service: "github", tokenEnv: "T" }],
        },
      }),
    });
    await new SettingsController(ports).handle({
      type: "save",
      target: "workspace",
      draft: {
        projects: [
          { name: "F", key: "", sources: [{ url, startField: "", dueField: "", csv: "" }] },
        ],
        credentials: [],
        members: [],
      },
    });
    const result = sent.find((m) => m.type === "saveResult");
    expect(result).toMatchObject({ ok: true, issues: [] });
  });

  it("CSV の相対パスは、フォルダーへの保存では通り、ユーザーの設定への保存では断る(docs/データ構造.md)", async () => {
    const draft = {
      projects: [
        {
          name: "C",
          key: "",
          sources: [
            {
              url: "https://example.backlog.com/projects/DEMO",
              startField: "",
              dueField: "",
              csv: "data/issues.csv",
            },
          ],
        },
      ],
      credentials: [],
      members: [],
    };
    const folder = () => ({ hasFolder: true, trusted: true, path: "/work/repo" });
    const toFolder = makePorts({ folder });
    await new SettingsController(toFolder.ports).handle({
      type: "save",
      target: "workspace",
      draft,
    });
    expect(toFolder.sent.find((m) => m.type === "saveResult")).toMatchObject({ ok: true });

    const toUser = makePorts({ folder });
    await new SettingsController(toUser.ports).handle({ type: "save", target: "global", draft });
    expect(toUser.sent.find((m) => m.type === "saveResult")).toMatchObject({
      ok: false,
      issues: [{ path: "projects[0].sources[0].csv", kind: "csv-place" }],
    });
    expect(toUser.ports.write).not.toHaveBeenCalled();
  });

  it("フォルダーの設定を読むとき、CSV の相対パスを間違いにしない", async () => {
    const { ports, sent } = makePorts({
      folder: () => ({ hasFolder: true, trusted: true, path: "/work/repo" }),
      read: readBy({
        workspace: {
          projects: [
            {
              name: "C",
              sources: [{ url: "https://example.backlog.com/projects/DEMO", csv: "data/a.csv" }],
            },
          ],
        },
      }),
    });
    await new SettingsController(ports).handle({ type: "load", target: "workspace" });
    const message = sent.find((m) => m.type === "settings");
    expect(message?.type === "settings" && message.loadIssues).toEqual([]);
  });

  it("保存は選んだ保存先の3つの設定だけを書く。新しい送り先の確認の記録は作らず更新しない", async () => {
    const { ports } = makePorts();
    await new SettingsController(ports).handle({
      type: "save",
      target: "workspace",
      draft: draftOf("A"),
    });
    const calls = vi.mocked(ports.write).mock.calls;
    expect(calls.map(([t, n]) => `${t}:${n}`)).toEqual([
      "workspace:projects",
      "workspace:credentials",
      "workspace:members",
    ]);
  });
});

describe("外での変更と初めての保存の通知(T045、FR-020、FR-021)", () => {
  const withProjects = (name: string) => ({
    projects: [{ name, sources: ["https://github.com/o/r"] }],
    credentials: undefined,
    members: undefined,
  });

  it("最後に送った中身と違うときだけ settings を送る", async () => {
    let current = withProjects("A");
    const { ports, sent } = makePorts({ read: () => current });
    const controller = new SettingsController(ports);
    await controller.handle({ type: "ready" });
    controller.configChanged();
    expect(sent).toHaveLength(1);
    current = withProjects("B");
    controller.configChanged();
    expect(sent).toHaveLength(2);
    const last = sent[1];
    expect(last?.type === "settings" && last.draft.projects[0]?.name).toBe("B");
    controller.configChanged();
    expect(sent).toHaveLength(2);
  });

  it("自分の保存では送らない(保存の間と、書き終えたあと)", async () => {
    let current = withProjects("A");
    const holder: { controller?: SettingsController } = {};
    const write = vi.fn((_t: string, name: string, value: unknown) => {
      if (name === "projects") current = { ...current, projects: value as never };
      holder.controller?.configChanged();
      return Promise.resolve();
    });
    const empty = { projects: undefined, credentials: undefined, members: undefined };
    const { ports, sent } = makePorts({
      read: (target) => (target === "global" ? current : empty),
      write,
    });
    const controller = new SettingsController(ports);
    holder.controller = controller;
    await controller.handle({ type: "ready" });
    await controller.handle({ type: "save", target: "global", draft: draftOf("C") });
    controller.configChanged();
    expect(sent.filter((m) => m.type === "settings")).toHaveLength(1);
  });

  it("初めての保存の通知は保存先ごとに1回。閉じて開き直すと忘れる", async () => {
    const { ports } = makePorts();
    const controller = new SettingsController(ports);
    await controller.handle({ type: "save", target: "global", draft: draftOf("A") });
    await controller.handle({ type: "save", target: "global", draft: draftOf("B") });
    expect(ports.notify).toHaveBeenCalledTimes(1);
    await controller.handle({ type: "save", target: "workspace", draft: draftOf("B") });
    expect(ports.notify).toHaveBeenCalledTimes(2);
    await controller.closed();
    await controller.handle({ type: "save", target: "global", draft: draftOf("C") });
    expect(ports.notify).toHaveBeenCalledTimes(3);
  });

  it("検査で断られた保存では通知しない", async () => {
    const { ports } = makePorts();
    await new SettingsController(ports).handle({
      type: "save",
      target: "global",
      draft: draftOf(""),
    });
    expect(ports.notify).not.toHaveBeenCalled();
  });
});
