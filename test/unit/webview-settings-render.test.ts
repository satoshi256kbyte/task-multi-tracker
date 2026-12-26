// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  SettingsDraft,
  SettingsMessage,
  SettingsToExtension,
} from "../../src/core/settings-messages";
import { mountSettings } from "../../src/webview/settings-render";

function settings(draft: Partial<SettingsDraft> = {}): SettingsMessage {
  return {
    type: "settings",
    target: "global",
    targets: { global: true, workspace: true },
    draft: { projects: [], credentials: [], members: [], ...draft },
    loadIssues: [],
    shapeNotice: [],
    presence: {},
    presenceSkipped: false,
    other: { projects: false, members: false, credentials: false },
    oversize: false,
  };
}

const project = (name: string) => ({
  name,
  key: "",
  sources: [{ url: "https://github.com/o/r", startField: "", dueField: "", csv: "" }],
});

describe("設定の画面: 案件の表(T018)", () => {
  let posted: SettingsToExtension[];
  let view: ReturnType<typeof mountSettings>;
  beforeEach(() => {
    document.body.innerHTML = '<div id="root"></div>';
    posted = [];
    const post = vi.fn((m: SettingsToExtension) => {
      posted.push(m);
    });
    view = mountSettings(document.getElementById("root") as HTMLElement, { post });
  });

  const rows = () => document.querySelectorAll("table#projects tbody tr.project");
  const click = (selector: string, from: ParentNode = document) => {
    (from.querySelector(selector) as HTMLElement).click();
  };

  it("案件を足すと末尾に空の行が入り、先頭の入力欄に移る", () => {
    view.update(settings({ projects: [project("A")] }));
    click("#add-project");
    expect(rows()).toHaveLength(2);
    const first = rows()[1]?.querySelector("input");
    expect(document.activeElement).toBe(first);
    expect((first as HTMLInputElement).value).toBe("");
  });

  it("消すで行が消え、上へ・下へで順番が入れ替わる。端のボタンは disabled", () => {
    view.update(settings({ projects: [project("A"), project("B"), project("C")] }));
    const names = () =>
      [...rows()].map((r) => (r.querySelector("input.name") as HTMLInputElement).value);
    expect(rows()[0]?.querySelector<HTMLButtonElement>("button.up")?.disabled).toBe(true);
    expect(rows()[2]?.querySelector<HTMLButtonElement>("button.down")?.disabled).toBe(true);
    click("button.down", rows()[0]);
    expect(names()).toEqual(["B", "A", "C"]);
    click("button.up", rows()[2]);
    expect(names()).toEqual(["B", "C", "A"]);
    click("button.remove", rows()[0]);
    expect(names()).toEqual(["C", "A"]);
  });

  it("取得元を足せる。開始日と期限の項目名の欄がある", () => {
    view.update(settings({ projects: [project("A")] }));
    click("button.add-source", rows()[0]);
    const sources = rows()[0]?.querySelectorAll("div.source") ?? [];
    expect(sources).toHaveLength(2);
    expect(sources[0]?.querySelector("input.start-field")).not.toBeNull();
    expect(sources[0]?.querySelector("input.due-field")).not.toBeNull();
    expect(sources[0]?.querySelector("input.csv")).not.toBeNull();
  });

  it("CSV の場所は読み込んだ値のまま欄に出し、直した値を保存で送る", () => {
    const post = vi.fn();
    document.body.innerHTML = '<div id="root"></div>';
    const local = mountSettings(document.getElementById("root") as HTMLElement, { post });
    const url = "https://example.backlog.com/projects/DEMO";
    local.update(
      settings({
        projects: [
          { name: "A", key: "", sources: [{ url, startField: "", dueField: "", csv: "~/a.csv" }] },
        ],
      }),
    );
    const input = document.querySelector<HTMLInputElement>("div.source input.csv");
    expect(input?.value).toBe("~/a.csv");
    expect(input?.getAttribute("aria-label")).toBe("CSV の場所");
    if (input === null) return;
    input.value = "~/b.csv";
    input.dispatchEvent(new Event("input"));
    (document.getElementById("save") as HTMLButtonElement).click();
    const saved = post.mock.calls.map((c) => c[0] as { type: string; draft?: SettingsDraft });
    const draft = saved.find((m) => m.type === "save")?.draft;
    expect(draft?.projects[0]?.sources[0]?.csv).toBe("~/b.csv");
  });

  it("CSV の場所の理由は、CSV の欄の横に出し、場所の文字を入れない", () => {
    const url = "https://example.backlog.com/projects/DEMO";
    view.update(
      settings({
        projects: [
          {
            name: "A",
            key: "",
            sources: [{ url, startField: "", dueField: "", csv: "/x/SECRET.txt" }],
          },
        ],
      }),
    );
    view.update({
      type: "saveResult",
      ok: false,
      issues: [{ path: "projects[0].sources[0].csv", kind: "csv-place" }],
      written: [],
      failed: false,
    });
    const input = document.querySelector<HTMLInputElement>("div.source input.csv");
    const note = document.getElementById(input?.getAttribute("aria-describedby") ?? "");
    expect(note?.textContent).not.toBe("");
    expect(note?.textContent).not.toContain("SECRET");
  });

  it("保存で draft を送り、結果を受け取るまで保存ボタンは disabled", () => {
    view.update(settings({ projects: [project("A")] }));
    const save = document.getElementById("save") as HTMLButtonElement;
    expect(save.disabled).toBe(false);
    save.click();
    const sent = posted.at(-1);
    expect(sent?.type).toBe("save");
    expect(save.disabled).toBe(true);
    save.click();
    expect(posted.filter((m) => m.type === "save")).toHaveLength(1);
    view.update({ type: "saveResult", ok: true, issues: [], written: ["projects"], failed: false });
    expect(save.disabled).toBe(false);
    expect(document.getElementById("banner")?.textContent).toBe("保存しました");
  });

  it("変更の印は、最後に受け取った内容と比べる。元に戻せば消える。編集で draft を送る", () => {
    view.update(settings({ projects: [project("A")] }));
    const dirty = document.getElementById("dirty") as HTMLElement;
    expect(dirty.textContent).toBe("");
    const input = rows()[0]?.querySelector("input.name") as HTMLInputElement;
    input.value = "AB";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    expect(dirty.textContent).not.toBe("");
    expect(posted.at(-1)?.type).toBe("draft");
    input.value = "A";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    expect(dirty.textContent).toBe("");
  });

  it("入力の値は textContent や HTML ではなく value に入る", () => {
    view.update(settings({ projects: [project("<b>x</b>")] }));
    const input = rows()[0]?.querySelector("input.name") as HTMLInputElement;
    expect(input.value).toBe("<b>x</b>");
    expect(document.querySelector("table#projects b")).toBeNull();
  });
});

describe("設定の画面: 骨組み(T015)", () => {
  it("3つのタブと3つの表と上の帯の部品がある。保存先の変更で load を送る", () => {
    document.body.innerHTML = '<div id="root"></div>';
    const posted: SettingsToExtension[] = [];
    const view = mountSettings(document.getElementById("root") as HTMLElement, {
      post: (m) => {
        posted.push(m);
      },
    });
    expect(document.querySelectorAll("button[role=tab]")).toHaveLength(3);
    for (const id of ["projects", "credentials", "members"]) {
      expect(document.querySelector(`table#${id}`)).not.toBeNull();
    }
    for (const id of ["banner", "target", "save", "dirty"]) {
      expect(document.getElementById(id)).not.toBeNull();
    }
    view.update({ ...settings(), targets: { global: true, workspace: "no-folder" } });
    const workspace = document.querySelector<HTMLOptionElement>("option[value=workspace]");
    expect(workspace?.disabled).toBe(true);
    const target = document.getElementById("target") as HTMLSelectElement;
    target.value = "global";
    target.dispatchEvent(new Event("change"));
    expect(posted.at(-1)).toEqual({ type: "load", target: "global" });
  });
});

describe("設定の画面: 理由の描画(T028)", () => {
  const setup = () => {
    document.body.innerHTML = '<div id="root"></div>';
    const view = mountSettings(document.getElementById("root") as HTMLElement, { post: vi.fn() });
    return view;
  };

  it("理由を項目の横に文字で出し、入力欄と結び、入れた内容を残す。タブに数を出す", () => {
    const view = setup();
    view.update(settings({ projects: [project("A"), project("A")] }));
    view.update({
      type: "saveResult",
      ok: false,
      issues: [{ path: "projects[1].name", kind: "name-duplicate" }],
      written: [],
      failed: false,
    });
    const issue = document.querySelector("table#projects span.issue");
    expect(issue?.textContent).not.toBe("");
    const rows = document.querySelectorAll("table#projects tr.project");
    const input = rows[1]?.querySelector("input.name") as HTMLInputElement;
    expect(input.value).toBe("A");
    expect(input.getAttribute("aria-describedby")).toBe(issue?.id);
    expect(document.querySelector("button[role=tab]")?.textContent).toContain("1");
    expect((document.getElementById("save") as HTMLButtonElement).disabled).toBe(false);
  });

  it("書けなかった設定の帯と、上限超えの1行を出す", () => {
    const view = setup();
    view.update(settings());
    view.update({ type: "saveResult", ok: false, issues: [], written: [], failed: true });
    expect(document.getElementById("banner")?.textContent).toBe("設定のファイルに書けませんでした");
    view.update({ ...settings(), oversize: true });
    expect(document.getElementById("banner")?.textContent).toBe("画面で扱える大きさを超えています");
  });

  it("<img onerror> を入れても要素が増えない", () => {
    const view = setup();
    view.update(settings({ projects: [project("<img src=x onerror=alert(1)>")] }));
    view.update({
      type: "saveResult",
      ok: false,
      issues: [{ path: "projects[0].name", kind: "name-length" }],
      written: [],
      failed: false,
    });
    expect(document.querySelector("img")).toBeNull();
  });
});

describe("設定の画面: 割り当ての表(T033、FR-004、FR-013、FR-014)", () => {
  let view: ReturnType<typeof mountSettings>;
  beforeEach(() => {
    document.body.innerHTML = '<div id="root"></div>';
    view = mountSettings(document.getElementById("root") as HTMLElement, { post: vi.fn() });
  });
  const credential = (tokenEnv: string) => ({
    urlPrefix: "https://github.com/",
    service: "github",
    tokenEnv,
  });
  const rows = () => [...document.querySelectorAll("table#credentials tbody tr.credential")];

  it("ある・ないは文字だけ。presence にない名前は「保存すると分かります」", () => {
    const message = settings({
      projects: [{ name: "A", key: "k1", sources: [] }],
      credentials: [credential("GH_TOKEN"), credential("NEW_TOKEN")],
    });
    message.presence = { GH_TOKEN: true, GH_TOKEN_k1: false };
    view.update(message);
    const [first, second] = rows();
    expect(first?.querySelector(".presence")?.textContent).toBe("ある");
    expect(first?.querySelector(".presence input")).toBeNull();
    expect(first?.querySelector(".key-names")?.textContent).toContain("GH_TOKEN_k1");
    expect(first?.querySelector(".key-names")?.textContent).toContain("ない");
    expect(second?.querySelector(".presence")?.textContent).toBe("保存すると分かります");
  });

  it("値を入れる欄がない。環境変数の名前は type=text と autocomplete=off", () => {
    view.update(settings({ credentials: [credential("GH_TOKEN")] }));
    const input = document.querySelector<HTMLInputElement>("table#credentials input.token-env");
    expect(input?.type).toBe("text");
    expect(input?.getAttribute("autocomplete")).toBe("off");
    expect(document.querySelectorAll("table#credentials input[type=password]")).toHaveLength(0);
    expect(document.querySelectorAll("table#credentials input")).toHaveLength(2);
  });

  it("presenceSkipped のとき1行の案内を出す", () => {
    const message = settings({ credentials: [credential("GH_TOKEN")] });
    message.presenceSkipped = true;
    view.update(message);
    expect(document.querySelector("#presence-skipped")?.textContent).toContain("多すぎ");
  });
});

describe("設定の画面: 保存先の選択(T038、FR-009、FR-026)", () => {
  let posted: SettingsToExtension[];
  let view: ReturnType<typeof mountSettings>;
  beforeEach(() => {
    document.body.innerHTML = '<div id="root"></div>';
    posted = [];
    view = mountSettings(document.getElementById("root") as HTMLElement, {
      post: (m) => {
        posted.push(m);
      },
    });
  });
  const text = (id: string) => document.getElementById(id)?.textContent ?? "";
  const choose = (value: string) => {
    const select = document.getElementById("target") as HTMLSelectElement;
    select.value = value;
    select.dispatchEvent(new Event("change"));
  };

  it("選べない保存先は disabled で、理由が #target-note に出る", () => {
    view.update({ ...settings(), targets: { global: true, workspace: "no-folder" } });
    expect(text("target-note")).toBe("フォルダーを開いていません");
    view.update({ ...settings(), targets: { global: true, workspace: "untrusted" } });
    expect(text("target-note")).toBe("信頼していないフォルダーです");
    view.update(settings());
    expect(text("target-note")).toBe("");
    expect(document.querySelector<HTMLOptionElement>("option[value=workspace]")?.disabled).toBe(
      false,
    );
  });

  it("このフォルダーのとき、ユーザーの設定に値があれば p#other-note に1行出る", () => {
    const other = { projects: true, members: false, credentials: true };
    view.update({ ...settings(), target: "workspace", other });
    const note = document.querySelector("p#other-note") as HTMLElement;
    expect(note.hidden).toBe(false);
    expect(note.textContent).toContain(
      "ユーザーの設定の案件は、このフォルダーに案件があるあいだは使われません",
    );
    expect(note.textContent).toContain("ユーザーの設定の割り当ても使われます");
    view.update({ ...settings(), target: "workspace" });
    expect(note.hidden).toBe(true);
    view.update({ ...settings(), target: "global", other });
    expect(note.hidden).toBe(true);
  });

  it("変更がなければそのまま load を送る", () => {
    view.update(settings());
    choose("workspace");
    expect(posted.at(-1)).toEqual({ type: "load", target: "workspace" });
  });

  it("変更があれば確認の帯を出し、捨てるで load、戻すで元の保存先のまま", () => {
    view.update(settings());
    (document.getElementById("add-project") as HTMLElement).click();
    posted.length = 0;
    choose("workspace");
    expect(posted.some((m) => m.type === "load")).toBe(false);
    expect(text("banner")).toContain("保存していない変更");
    (document.querySelector("#banner button.keep") as HTMLElement).click();
    expect((document.getElementById("target") as HTMLSelectElement).value).toBe("global");
    expect(text("banner")).toBe("");
    choose("workspace");
    (document.querySelector("#banner button.discard") as HTMLElement).click();
    expect(posted.at(-1)).toEqual({ type: "load", target: "workspace" });
  });
});

describe("設定の画面: 担当者の対応表(T042、FR-005、FR-027)", () => {
  let posted: SettingsToExtension[];
  let view: ReturnType<typeof mountSettings>;
  beforeEach(() => {
    document.body.innerHTML = '<div id="root"></div>';
    posted = [];
    view = mountSettings(document.getElementById("root") as HTMLElement, {
      post: (m) => {
        posted.push(m);
      },
    });
  });
  const rows = () => [...document.querySelectorAll("table#members tbody tr.member")];
  const click = (selector: string, from: ParentNode = document) => {
    (from.querySelector(selector) as HTMLElement).click();
  };
  const accountValues = (row: Element | undefined) =>
    [...(row?.querySelectorAll("input.account") ?? [])].map((e) => (e as HTMLInputElement).value);

  it("名前と表記が並ぶ。人を足すと空の行が末尾に入り、消すで行が消える", () => {
    view.update(settings({ members: [{ name: "A", accounts: ["a1", "a2"] }] }));
    expect(rows()).toHaveLength(1);
    expect((rows()[0]?.querySelector("input.name") as HTMLInputElement).value).toBe("A");
    expect(accountValues(rows()[0])).toEqual(["a1", "a2"]);
    click("#add-member");
    expect(rows()).toHaveLength(2);
    click("button.remove", rows()[0]);
    expect(rows()).toHaveLength(1);
    expect((rows()[0]?.querySelector("input.name") as HTMLInputElement).value).toBe("");
  });

  it("表記をいくつでも足せ、1つずつ消せる。編集で draft を送る", () => {
    view.update(settings({ members: [{ name: "A", accounts: ["a1"] }] }));
    click("button.add-account", rows()[0]);
    expect(accountValues(rows()[0])).toEqual(["a1", ""]);
    const second = rows()[0]?.querySelectorAll("input.account")[1] as HTMLInputElement;
    second.value = "a2";
    second.dispatchEvent(new Event("input"));
    const last = posted[posted.length - 1];
    expect(last?.type === "draft" && last.draft.members).toEqual([
      { name: "A", accounts: ["a1", "a2"] },
    ]);
    click("button.remove-account", rows()[0]);
    expect(accountValues(rows()[0])).toEqual(["a2"]);
  });

  it("理由を名前の横に出す", () => {
    view.update(
      settings({
        members: [
          { name: "A", accounts: ["a"] },
          { name: "A", accounts: ["b"] },
        ],
      }),
    );
    view.update({
      type: "saveResult",
      ok: false,
      issues: [{ path: "members[1].name", kind: "name-duplicate" }],
      written: [],
      failed: false,
    });
    const issue = rows()[1]?.querySelector("span.issue");
    expect(issue?.textContent).not.toBe("");
    expect(rows()[0]?.querySelector("span.issue")).toBeNull();
  });
});

describe("設定の画面: 外での変更(T047、FR-020)", () => {
  let view: ReturnType<typeof mountSettings>;
  let posted: SettingsToExtension[];
  beforeEach(() => {
    document.body.innerHTML = '<div id="root"></div>';
    posted = [];
    view = mountSettings(document.getElementById("root") as HTMLElement, {
      post: (m) => {
        posted.push(m);
      },
    });
  });
  const names = () =>
    [...document.querySelectorAll("table#projects tbody tr.project input.name")].map(
      (i) => (i as HTMLInputElement).value,
    );

  it("変更がなければ、問い合わせの答えでない settings をそのまま反映する", () => {
    view.update(settings({ projects: [project("A")] }));
    view.update(settings({ projects: [project("B")] }));
    expect(names()).toEqual(["B"]);
    expect(document.getElementById("banner")?.textContent).toBe("");
  });

  it("変更があれば帯を出し、選ぶまで入れた内容を残す。読み直すで反映する", () => {
    view.update(settings({ projects: [project("A")] }));
    const input = document.querySelector("input.name") as HTMLInputElement;
    input.value = "入力中";
    input.dispatchEvent(new Event("input"));
    view.update(settings({ projects: [project("B")] }));
    expect(document.getElementById("banner")?.textContent).toContain("設定が外で変わりました");
    expect(names()).toEqual(["入力中"]);
    (document.querySelector("#banner button.reload") as HTMLElement).click();
    expect(names()).toEqual(["B"]);
    expect(document.getElementById("banner")?.textContent).toBe("");
  });

  it("load への答えは、変更があっても反映する", () => {
    view.update(settings({ projects: [project("A")] }));
    const input = document.querySelector("input.name") as HTMLInputElement;
    input.value = "入力中";
    input.dispatchEvent(new Event("input"));
    (document.getElementById("target") as HTMLSelectElement).value = "workspace";
    (document.getElementById("target") as HTMLSelectElement).dispatchEvent(new Event("change"));
    (document.querySelector("#banner button.discard") as HTMLElement).click();
    expect(posted[posted.length - 1]?.type).toBe("load");
    view.update({ ...settings({ projects: [project("W")] }), target: "workspace" });
    expect(names()).toEqual(["W"]);
  });
});
