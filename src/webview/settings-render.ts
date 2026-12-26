// 設定の画面の描画(contracts/settings-ui.md)。値は `textContent` と `value` だけで入れる(FR-015、FR-027)。
// 画面側では検査しない(research R-01、R-03)。
import { tokenEnvNames } from "../core/token-names";
import type {
  CredentialRow,
  ExtensionToSettings,
  MemberRow,
  ProjectRow,
  SettingsDraft,
  SettingsIssue,
  SettingsMessage,
  IssueKind,
  SettingsTarget,
  SettingsToExtension,
  SourceRow,
} from "../core/settings-messages";

export interface SettingsHandlers {
  post(message: SettingsToExtension): void;
}

export interface SettingsView {
  update(message: ExtensionToSettings): void;
}

const TABS = [
  { id: "projects", label: "案件" },
  { id: "credentials", label: "トークンの割り当て" },
  { id: "members", label: "担当者の対応表" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: { id?: string; text?: string } = {},
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props.id !== undefined) node.id = props.id;
  if (props.text !== undefined) node.textContent = props.text;
  return node;
}

const emptySource = (): SourceRow => ({ url: "", startField: "", dueField: "", csv: "" });
const emptyCredential = (): CredentialRow => ({ urlPrefix: "", service: "", tokenEnv: "" });
const emptyMember = (): MemberRow => ({ name: "", accounts: [""] });
const emptyProject = (): ProjectRow => ({ name: "", key: "", sources: [emptySource()] });
const clone = (draft: SettingsDraft): SettingsDraft =>
  JSON.parse(JSON.stringify(draft)) as SettingsDraft;

/** 理由の文は固定の表から選ぶ。値は入れない(FR-011) */
const ISSUE_TEXT: Record<IssueKind, string> = {
  shape: "形が正しくありません",
  "name-length": "名前の長さが正しくありません",
  "name-duplicate": "名前が重なっています",
  "key-format": "キーの形が正しくありません",
  "key-duplicate": "キーが重なっています",
  "sources-empty": "取得元が1つもありません",
  "url-shape": "URL の形が正しくありません",
  "service-required": "サービスを選んでください",
  "csv-place":
    "CSV の場所が使えません(Backlog の URL だけ。末尾は .csv。相対パスはこのフォルダーの設定だけ)",
  "service-unknown": "サービスが正しくありません",
  "prefix-format": "URL の頭の形が正しくありません",
  "prefix-duplicate": "URL の頭が重なっています",
  "env-format": "環境変数の名前の形が正しくありません",
  "accounts-empty": "表記が1つもありません",
  "account-blank": "表記が空です",
};

const TARGET_LABELS: Record<SettingsTarget, string> = {
  global: "ユーザーの設定",
  workspace: "このフォルダー",
};

const TARGET_REASON: Record<"no-folder" | "untrusted", string> = {
  "no-folder": "フォルダーを開いていません",
  untrusted: "信頼していないフォルダーです",
};

/** 「このフォルダー」のとき、ユーザーの設定との関係を1行で出す(FR-026) */
function otherText(message: SettingsMessage): string {
  if (message.target !== "workspace") return "";
  const used: string[] = [];
  if (message.other.projects) used.push("案件");
  if (message.other.members) used.push("担当者の対応表");
  const parts: string[] = [];
  if (used.length > 0) {
    parts.push(
      `ユーザーの設定の${used.join("と")}は、このフォルダーに${used.join("と")}があるあいだは使われません。`,
    );
  }
  if (message.other.credentials) {
    parts.push(
      "ユーザーの設定の割り当ても使われます。「ある」「ない」は、この表の名前の分だけです。",
    );
  }
  return parts.join("");
}

function button(text: string, className: string, onClick: () => void): HTMLButtonElement {
  const b = el("button", { text });
  b.type = "button";
  b.className = className;
  b.addEventListener("click", onClick);
  return b;
}

function cell(...children: HTMLElement[]): HTMLTableCellElement {
  const td = el("td");
  td.append(...children);
  return td;
}

export function mountSettings(root: HTMLElement, handlers: SettingsHandlers): SettingsView {
  root.textContent = "";
  const header = el("header");
  header.append(el("h1", { text: "設定" }));
  const target = el("select", { id: "target" });
  for (const value of ["global", "workspace"] as const) {
    const option = el("option", { text: TARGET_LABELS[value] });
    option.value = value;
    target.append(option);
  }
  const save = el("button", { id: "save", text: "保存" });
  const dirty = el("span", { id: "dirty" });
  const targetNote = el("span", { id: "target-note" });
  targetNote.className = "note";
  header.append(target, targetNote, save, dirty);

  const banner = el("div", { id: "banner" });
  const otherNote = el("p", { id: "other-note" });
  otherNote.className = "note";
  otherNote.hidden = true;
  const presenceNote = el("p", { id: "presence-skipped" });
  presenceNote.hidden = true;
  const tablist = el("div");
  tablist.setAttribute("role", "tablist");
  const tables = new Map<TabId, HTMLTableElement>();
  const tabs = new Map<TabId, HTMLButtonElement>();

  function select(id: TabId): void {
    for (const [tabId, tab] of tabs) {
      tab.setAttribute("aria-selected", String(tabId === id));
      const table = tables.get(tabId);
      if (table !== undefined) table.hidden = tabId !== id;
    }
  }
  for (const { id, label } of TABS) {
    const tab = el("button", { text: label });
    tab.setAttribute("role", "tab");
    tab.addEventListener("click", () => {
      select(id);
    });
    tabs.set(id, tab);
    tablist.append(tab);
    tables.set(id, el("table", { id }));
  }
  root.append(header, banner, otherNote, presenceNote, tablist, ...tables.values());
  select("projects");

  let current: SettingsTarget = "global";
  let draft: SettingsDraft = { projects: [], credentials: [], members: [] };
  let saved: SettingsDraft = clone(draft);
  let saving = false;
  let issues: SettingsIssue[] = [];
  let presence: Record<string, boolean> = {};
  /** `ready` か `load` を送ったあと、答えの `settings` を待っているか(research R-04) */
  let awaiting = true;

  /** 入力欄の横に理由を出し、入力欄と結ぶ。理由がなければそのまま返す */
  function withIssue(input: HTMLInputElement, path: string): HTMLElement {
    const found = issues.filter((x) => x.path === path);
    if (found.length === 0) return input;
    const wrap = el("span");
    const span = el("span", { text: found.map((x) => ISSUE_TEXT[x.kind]).join("。") });
    span.className = "issue";
    span.id = `issue-${path.replace(/[^a-z0-9]+/gi, "-")}`;
    input.setAttribute("aria-describedby", span.id);
    wrap.append(input, span);
    return wrap;
  }
  function refreshTabs(): void {
    for (const { id, label } of TABS) {
      const count = issues.filter((x) => x.path.startsWith(id)).length;
      const tab = tabs.get(id);
      if (tab !== undefined)
        tab.textContent = count > 0 ? `${label}(理由 ${String(count)} 件)` : label;
    }
  }

  function refreshDirty(): void {
    dirty.textContent =
      JSON.stringify(draft) === JSON.stringify(saved) ? "" : "保存していない変更があります";
  }
  function edited(): void {
    refreshDirty();
    handlers.post({ type: "draft", target: current, draft: clone(draft) });
  }
  function field(
    className: string,
    label: string,
    value: string,
    set: (value: string) => void,
  ): HTMLInputElement {
    const input = el("input");
    input.type = "text";
    input.className = className;
    input.autocomplete = "off";
    input.value = value;
    input.setAttribute("aria-label", label);
    input.addEventListener("input", () => {
      set(input.value);
      edited();
    });
    return input;
  }

  function renderProjects(focusLast: boolean): void {
    const table = tables.get("projects");
    if (table === undefined) return;
    table.textContent = "";
    const headRow = el("tr");
    for (const text of ["名前", "キー", "取得元", "操作"]) headRow.append(el("th", { text }));
    const thead = el("thead");
    thead.append(headRow);
    const body = el("tbody");
    const rerender = (): void => {
      renderProjects(false);
      edited();
    };
    const projects = draft.projects;
    projects.forEach((project, index) => {
      const at = `projects[${String(index)}]`;
      const row = el("tr");
      row.className = "project";
      const sources = el("td");
      project.sources.forEach((source, sourceIndex) => {
        const box = el("div");
        box.className = "source";
        box.append(
          withIssue(
            field("url", "取得元の URL", source.url, (v) => {
              source.url = v;
            }),
            `${at}.sources[${String(sourceIndex)}]`,
          ),
          field("start-field", "開始日の項目名", source.startField, (v) => {
            source.startField = v;
          }),
          field("due-field", "期限の項目名", source.dueField, (v) => {
            source.dueField = v;
          }),
          withIssue(
            field("csv", "CSV の場所", source.csv, (v) => {
              source.csv = v;
            }),
            `${at}.sources[${String(sourceIndex)}].csv`,
          ),
        );
        sources.append(box);
      });
      const sourcesIssue = issues.find((x) => x.path === `${at}.sources`);
      if (sourcesIssue !== undefined) {
        const note = el("span", { text: ISSUE_TEXT[sourcesIssue.kind] });
        note.className = "issue";
        sources.append(note);
      }
      sources.append(
        button("取得元を足す", "add-source", () => {
          project.sources.push(emptySource());
          rerender();
        }),
      );
      const up = button("上へ", "up", () => {
        projects.splice(index - 1, 2, project, projects[index - 1] as ProjectRow);
        rerender();
      });
      up.disabled = index === 0;
      const down = button("下へ", "down", () => {
        projects.splice(index, 2, projects[index + 1] as ProjectRow, project);
        rerender();
      });
      down.disabled = index === projects.length - 1;
      const remove = button("消す", "remove", () => {
        projects.splice(index, 1);
        rerender();
      });
      row.append(
        cell(
          withIssue(
            field("name", "案件の名前", project.name, (v) => {
              project.name = v;
            }),
            `${at}.name`,
          ),
        ),
        cell(
          withIssue(
            field("key", "案件のキー", project.key, (v) => {
              project.key = v;
            }),
            `${at}.key`,
          ),
        ),
        sources,
        cell(up, down, remove),
      );
      body.append(row);
    });
    const add = button("案件を足す", "add-project", () => {
      projects.push(emptyProject());
      renderProjects(true);
      edited();
    });
    add.id = "add-project";
    const addCell = cell(add);
    addCell.colSpan = 4;
    const tfoot = el("tfoot");
    const footRow = el("tr");
    footRow.append(addCell);
    tfoot.append(footRow);
    table.append(thead, body, tfoot);
    if (focusLast) {
      const rows = body.querySelectorAll("tr.project");
      rows[rows.length - 1]?.querySelector("input")?.focus();
    }
  }

  function presenceText(name: string): string {
    const value = presence[name];
    return value === undefined ? "保存すると分かります" : value ? "ある" : "ない";
  }

  function renderCredentials(): void {
    const table = tables.get("credentials");
    if (table === undefined) return;
    table.textContent = "";
    const headRow = el("tr");
    for (const text of ["URL の頭", "サービス", "環境変数の名前", "値", "操作"])
      headRow.append(el("th", { text }));
    const thead = el("thead");
    thead.append(headRow);
    const body = el("tbody");
    const rerender = (): void => {
      renderCredentials();
      edited();
    };
    const list = draft.credentials;
    list.forEach((credential, index) => {
      const at = `credentials[${String(index)}]`;
      const row = el("tr");
      row.className = "credential";
      const service = el("select");
      service.className = "service";
      service.setAttribute("aria-label", "サービス");
      for (const [value, text] of [
        ["", "選んでください"],
        ["backlog", "Backlog"],
        ["github", "GitHub"],
        ["gitlab", "GitLab"],
      ] as const) {
        const option = el("option", { text });
        option.value = value;
        service.append(option);
      }
      service.value = credential.service;
      service.addEventListener("change", () => {
        credential.service = service.value;
        edited();
      });
      const names = tokenEnvNames([credential], draft.projects).slice(1);
      const status = el("td");
      status.append(el("span", { text: presenceText(credential.tokenEnv) }));
      status.firstElementChild?.classList.add("presence");
      const keyNames = el("div");
      keyNames.className = "key-names";
      keyNames.textContent = names.map((name) => `${name}: ${presenceText(name)}`).join(" / ");
      status.append(keyNames);
      const remove = button("消す", "remove", () => {
        list.splice(index, 1);
        rerender();
      });
      row.append(
        cell(
          withIssue(
            field("url-prefix", "URL の頭", credential.urlPrefix, (v) => {
              credential.urlPrefix = v;
            }),
            `${at}.urlPrefix`,
          ),
        ),
        cell(service),
        cell(
          withIssue(
            field("token-env", "環境変数の名前", credential.tokenEnv, (v) => {
              credential.tokenEnv = v;
            }),
            `${at}.tokenEnv`,
          ),
        ),
        status,
        cell(remove),
      );
      body.append(row);
    });
    const add = button("割り当てを足す", "add-credential", () => {
      list.push(emptyCredential());
      renderCredentials();
      edited();
    });
    const addCell = cell(add);
    addCell.colSpan = 5;
    const tfoot = el("tfoot");
    const footRow = el("tr");
    footRow.append(addCell);
    tfoot.append(footRow);
    table.append(thead, body, tfoot);
  }

  function renderMembers(): void {
    const table = tables.get("members");
    if (table === undefined) return;
    table.textContent = "";
    const headRow = el("tr");
    for (const text of ["名前", "表記", "操作"]) headRow.append(el("th", { text }));
    const thead = el("thead");
    thead.append(headRow);
    const body = el("tbody");
    const rerender = (): void => {
      renderMembers();
      edited();
    };
    const list = draft.members;
    list.forEach((member, index) => {
      const at = `members[${String(index)}]`;
      const row = el("tr");
      row.className = "member";
      const accounts = el("td");
      member.accounts.forEach((account, accountIndex) => {
        const box = el("div");
        box.className = "account-row";
        box.append(
          withIssue(
            field("account", "表記", account, (v) => {
              member.accounts[accountIndex] = v;
            }),
            `${at}.accounts[${String(accountIndex)}]`,
          ),
          button("表記を消す", "remove-account", () => {
            member.accounts.splice(accountIndex, 1);
            rerender();
          }),
        );
        accounts.append(box);
      });
      const accountsIssue = issues.find((x) => x.path === `${at}.accounts`);
      if (accountsIssue !== undefined) {
        const note = el("span", { text: ISSUE_TEXT[accountsIssue.kind] });
        note.className = "issue";
        accounts.append(note);
      }
      accounts.append(
        button("表記を足す", "add-account", () => {
          member.accounts.push("");
          rerender();
        }),
      );
      const remove = button("消す", "remove", () => {
        list.splice(index, 1);
        rerender();
      });
      row.append(
        cell(
          withIssue(
            field("name", "担当者の名前", member.name, (v) => {
              member.name = v;
            }),
            `${at}.name`,
          ),
        ),
        accounts,
        cell(remove),
      );
      body.append(row);
    });
    const add = button("人を足す", "add-member", () => {
      list.push(emptyMember());
      renderMembers();
      edited();
    });
    add.id = "add-member";
    const addCell = cell(add);
    addCell.colSpan = 3;
    const tfoot = el("tfoot");
    const footRow = el("tr");
    footRow.append(addCell);
    tfoot.append(footRow);
    table.append(thead, body, tfoot);
  }

  save.addEventListener("click", () => {
    if (saving) return;
    saving = true;
    save.disabled = true;
    banner.textContent = "";
    handlers.post({ type: "save", target: current, draft: clone(draft) });
  });

  target.addEventListener("change", () => {
    const next: SettingsTarget = target.value === "workspace" ? "workspace" : "global";
    if (JSON.stringify(draft) === JSON.stringify(saved)) {
      awaiting = true;
      handlers.post({ type: "load", target: next });
      return;
    }
    // 変更があるときは、捨ててよいかを帯で聞く(Webview では confirm() が使えない。FR-009)
    banner.textContent = "保存していない変更があります。保存先を切り替えると捨てられます。";
    banner.append(
      button("捨てる", "discard", () => {
        banner.textContent = "";
        awaiting = true;
        handlers.post({ type: "load", target: next });
      }),
      button("戻す", "keep", () => {
        banner.textContent = "";
        target.value = current;
      }),
    );
  });

  return {
    update(message) {
      if (message.type === "saveResult") {
        saving = false;
        save.disabled = false;
        issues = message.issues;
        if (message.ok) {
          saved = clone(draft);
          refreshDirty();
          banner.textContent = "保存しました";
        } else if (message.failed) {
          banner.textContent = "設定のファイルに書けませんでした";
        }
        refreshTabs();
        renderProjects(false);
        renderCredentials();
        renderMembers();
        return;
      }
      const answer = awaiting;
      awaiting = false;
      if (!answer && JSON.stringify(draft) !== JSON.stringify(saved)) {
        // 外での変更。入れた内容は、読み直すを選ぶまで残す
        banner.textContent = "設定が外で変わりました。";
        banner.append(
          button("読み直す", "reload", () => {
            banner.textContent = "";
            apply(message);
          }),
        );
        return;
      }
      apply(message);
    },
  };

  function apply(message: SettingsMessage): void {
    current = message.target;
    target.value = message.target;
    for (const option of target.options) {
      if (option.value === "workspace") option.disabled = message.targets.workspace !== true;
    }
    targetNote.textContent =
      message.targets.workspace === true ? "" : TARGET_REASON[message.targets.workspace];
    otherNote.textContent = otherText(message);
    otherNote.hidden = otherNote.textContent === "";
    issues = [];
    banner.textContent = message.oversize ? "画面で扱える大きさを超えています" : "";
    refreshTabs();
    draft = clone(message.draft);
    saved = clone(message.draft);
    refreshDirty();
    presence = message.presence;
    presenceNote.hidden = !message.presenceSkipped;
    presenceNote.textContent = message.presenceSkipped
      ? "割り当てが多すぎるため、値の有無は調べていません"
      : "";
    renderProjects(false);
    renderCredentials();
    renderMembers();
  }
}
