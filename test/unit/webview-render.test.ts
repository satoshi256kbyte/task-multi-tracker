// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StateMessage } from "../../src/core/messages";
import { mountBoard as mountBoardRaw } from "../../src/webview/render";
import type { BoardHandlers } from "../../src/webview/render";

/**
 * 開いた直後はガントチャート(docs/機能-見せ方の切り替え.md)。一覧を前提にした既存のテストは、
 * 最初の描画のあとで一覧を選んでから始める。開いた直後の見せ方は、最後の describe で確かめる
 */
function mountBoard(target: HTMLElement, handlers: BoardHandlers = {}) {
  const board = mountBoardRaw(target, handlers);
  let first = true;
  return {
    update(next: StateMessage): void {
      board.update(next);
      if (!first) return;
      first = false;
      target.querySelector<HTMLButtonElement>("button.view-list")?.click();
    },
  };
}

function state(over: Partial<StateMessage> = {}): StateMessage {
  const base = (id: string, service: "backlog" | "github", title: string) => ({
    id,
    kind: "issue" as const,
    service,
    title,
    status: "未対応",
    closed: false,
    start: "2026-12-01",
    due: "2026-12-20",
    closedAt: null,
    updatedAt: "2026-12-01T00:00:00Z",
    sourceKey: service === "backlog" ? "backlog:b/PROJ_A" : "github:github.com/org/a",
    sourceLabel: service === "backlog" ? "PROJ_A" : "org/a",
    assigneeName: "山田",
    assigneeTip: null,
    review: null,
  });
  return {
    type: "state",
    projectName: "案件A",
    scope: { kind: "project" },
    tasks: [base("b1", "backlog", "Backlog の課題"), base("g1", "github", "GitHub の課題")],
    sources: [
      {
        sourceKey: "backlog:b/PROJ_A",
        sourceLabel: "PROJ_A",
        service: "backlog",
        fetchedAt: "2026-12-03T00:00:00Z",
        error: null,
      },
      {
        sourceKey: "github:github.com/org/a",
        sourceLabel: "org/a",
        service: "github",
        fetchedAt: "2026-12-01T00:00:00Z",
        error: null,
      },
    ],
    links: [],
    refreshing: false,
    ...over,
  };
}

function at<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error(`${String(index)} 番目がありません`);
  return item;
}

let root: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = '<div id="root"></div>';
  root = document.getElementById("root") as HTMLElement;
});

const titles = () => [...root.querySelectorAll("tbody tr .task-link")].map((c) => c.textContent);

describe("mountBoard", () => {
  it("案件の名前と、並び順どおりの課題を出す", () => {
    mountBoard(root).update(state());
    expect(root.querySelector("h1")?.textContent).toBe("案件A");
    expect(titles()).toEqual(["Backlog の課題", "GitHub の課題"]);
    expect(root.querySelector("tbody tr")?.textContent).toContain("PROJ_A");
  });

  it("題名の HTML は文字として出し、要素にしない(FR-013)", () => {
    const base = state();
    const evil = {
      ...at(base.tasks, 0),
      title: '<script>alert(1)</script><img src=x onerror="x()">',
    };
    mountBoard(root).update({ ...base, tasks: [evil] });
    expect(titles()).toEqual(['<script>alert(1)</script><img src=x onerror="x()">']);
    expect(root.querySelector("script")).toBeNull();
    expect(root.querySelector("img")).toBeNull();
  });

  it("最終更新は、見せている範囲で一番古い時刻を出す", () => {
    mountBoard(root).update(state());
    const text = root.querySelector(".last-updated")?.textContent ?? "";
    expect(text).toContain("最終更新");
    expect(text).toContain(new Date("2026-12-01T00:00:00Z").toLocaleString("ja-JP"));
  });

  it("一度も取っていない取得元があれば「未取得の取得元があります」と出す", () => {
    const base = state();
    const sources = [{ ...at(base.sources, 0), fetchedAt: null }, at(base.sources, 1)];
    mountBoard(root).update({ ...base, sources });
    expect(root.querySelector(".last-updated")?.textContent).toContain("未取得の取得元があります");
  });

  it("課題がなく未取得なら、更新を押すよう伝える", () => {
    const base = state();
    const sources = base.sources.map((s) => ({ ...s, fetchedAt: null }));
    mountBoard(root).update({ ...base, tasks: [], sources });
    expect(root.querySelector(".empty")?.textContent).toContain("更新を押してください");
    expect(root.querySelector("table")).toBeNull();
  });

  it("サービスの範囲は、そのサービスだけを出し、印を付けると他のサービスが足される", () => {
    mountBoard(root).update(state({ scope: { kind: "service", service: "github" } }));
    expect(titles()).toEqual(["GitHub の課題"]);
    const boxes = [...root.querySelectorAll<HTMLInputElement>("input[type=checkbox]")];
    expect(boxes.map((b) => b.checked)).toEqual([false, true]);
    at(boxes, 0).click();
    expect(titles()).toEqual(["Backlog の課題", "GitHub の課題"]);
  });

  it("取得元の範囲は、印を出さず「案件の全部を見る」で案件全体に戻る", () => {
    mountBoard(root).update(
      state({ scope: { kind: "source", sourceKey: "github:github.com/org/a" } }),
    );
    expect(titles()).toEqual(["GitHub の課題"]);
    expect(root.querySelector("input[type=checkbox]")).toBeNull();
    const button = root.querySelector<HTMLButtonElement>("button.show-all");
    expect(button?.textContent).toBe("案件の全部を見る");
    button?.click();
    expect(titles()).toEqual(["Backlog の課題", "GitHub の課題"]);
    expect(root.querySelector("button.show-all")).toBeNull();
  });

  it("同じ案件と範囲で状態が来ても、見せ方を変えない", () => {
    const view = mountBoard(root);
    const s = state({ scope: { kind: "service", service: "github" } });
    view.update(s);
    root.querySelector<HTMLInputElement>("input[type=checkbox]")?.click();
    view.update(s);
    expect(titles()).toHaveLength(2);
  });

  it("同じ範囲でも、案件の一覧から開き直したら、見せ方を作り直す", () => {
    const view = mountBoard(root);
    const s = state({ scope: { kind: "service", service: "github" }, openSeq: 1 });
    view.update(s);
    root.querySelector<HTMLInputElement>("input[type=checkbox]")?.click();
    view.update({ ...s, openSeq: 2 });
    expect(titles()).toEqual(["GitHub の課題"]);
  });

  it("範囲が変わったら、見せ方を作り直す", () => {
    const view = mountBoard(root);
    view.update(state({ scope: { kind: "service", service: "github" } }));
    view.update(state({ scope: { kind: "service", service: "backlog" } }));
    expect(titles()).toEqual(["Backlog の課題"]);
  });

  it("日付と担当がなければ空で出す", () => {
    const base = state();
    const bare = { ...at(base.tasks, 0), assigneeName: null, start: null, due: null };
    mountBoard(root).update({ ...base, tasks: [bare] });
    const cells = [...root.querySelectorAll("tbody tr td")].map((c) => c.textContent);
    expect(cells.slice(3)).toEqual(["", "", ""]);
  });
});

describe("種類と状態の文字(FR-005、FR-008、FR-012)", () => {
  const withTask = (over: Record<string, unknown>) => {
    const base = state();
    return { ...base, tasks: [{ ...at(base.tasks, 0), ...over }] };
  };
  const cellsOf = () => [...root.querySelectorAll("tbody tr td")].map((c) => c.textContent);

  it("種類とサービスの文字の列はなく、アイコンに置き換わっている(FR-001)", () => {
    mountBoard(root).update(withTask({ kind: "pull_request" }));
    const heads = [...root.querySelectorAll("th")].map((h) => h.textContent);
    expect(heads).not.toContain("種類");
    expect(heads).not.toContain("サービス");
    expect(root.querySelector("td.kind")).toBeNull();
    expect(root.querySelector("tbody tr .icon-kind.git-pull-request")).not.toBeNull();
  });

  it("merged は「マージ済み」、既知の語はそのまま、未知の状態は「不明」", () => {
    const view = mountBoard(root);
    view.update(withTask({ kind: "pull_request", status: "merged", closed: true }));
    expect(cellsOf()).toContain("マージ済み");
    for (const known of ["opened", "closed", "locked", "open", "draft"]) {
      view.update(withTask({ kind: "merge_request", status: known }));
      expect(cellsOf()).toContain(known);
    }
    view.update(withTask({ kind: "pull_request", status: "<b>x</b>" }));
    expect(cellsOf()).toContain("不明");
    expect(cellsOf()).not.toContain("<b>x</b>");
  });

  it("課題の状態は元のサービスの言葉のまま出す", () => {
    mountBoard(root).update(withTask({ kind: "issue", status: "処理中" }));
    expect(cellsOf()).toContain("処理中");
  });

  it("題名、状態、種類、取得元の名前は textContent で入れ、要素にしない", () => {
    const evil = "<img src=x onerror=x()>";
    const base = withTask({ kind: "pull_request", title: evil, status: evil, sourceLabel: evil });
    mountBoard(root).update(base);
    expect(root.querySelector("img")).toBeNull();
    expect(cellsOf()).toContain(evil);
    expect(root.querySelector(".task-link")?.textContent).toBe(evil);
  });
});

describe("題名を選んで元のサービスで開く(FR-009)", () => {
  it("題名を押すと、url ではなく id だけで onOpenTask を呼ぶ(一覧とガント)", () => {
    document.body.innerHTML = '<div id="root"></div>';
    const target = document.getElementById("root") as HTMLElement;
    const opened: string[] = [];
    const board = mountBoard(target, {
      onOpenTask: (id) => {
        opened.push(id);
      },
    });
    board.update(state());
    target.querySelector<HTMLButtonElement>("td.title button")?.click();
    target.querySelector<HTMLButtonElement>("button.view-gantt")?.click();
    target.querySelector<HTMLButtonElement>(".gantt-title button")?.click();
    expect(opened).toEqual(["b1", "b1"]);
  });
});

describe("更新ボタンと失敗の表示(FR-004、FR-005、FR-016)", () => {
  let root: HTMLElement;
  beforeEach(() => {
    document.body.innerHTML = '<div id="root"></div>';
    root = document.getElementById("root") as HTMLElement;
  });

  it("更新ボタンを押すと onRefresh を呼ぶ。更新中は押せない", () => {
    let calls = 0;
    const board = mountBoard(root, {
      onRefresh: () => {
        calls += 1;
      },
    });
    board.update(state());
    const button = root.querySelector<HTMLButtonElement>("button.refresh");
    button?.click();
    expect(calls).toBe(1);
    expect(button?.disabled).toBe(false);

    board.update(state({ refreshing: true }));
    expect(root.querySelector<HTMLButtonElement>("button.refresh")?.disabled).toBe(true);
  });

  it("失敗した取得元ごとに1行、種類から作った文を出す。URL は出さない", () => {
    const base = state();
    const sources = base.sources.map((s, i) =>
      i === 0 ? { ...s, error: { kind: "auth" as const, status: 401 } } : s,
    );
    mountBoard(root).update({ ...base, sources });
    const lines = [...root.querySelectorAll(".error")].map((e) => e.textContent);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("PROJ_A");
    expect(lines[0]).toContain("期限切れ");
  });

  it("上限に当たった取得元は、あと何分かを textContent で出す", () => {
    const base = state();
    const sources = base.sources.map((s, i) =>
      i === 0 ? { ...s, error: { kind: "rateLimit" as const, status: 429, waitMinutes: 5 } } : s,
    );
    mountBoard(root).update({ ...base, sources });
    const line = root.querySelector(".error")?.textContent ?? "";
    expect(line).toContain("あと 5 分");
    expect(line).toContain("PROJ_A");
  });

  it("環境変数がないときは、その名前を出す", () => {
    const base = state();
    const sources = base.sources.map((s, i) =>
      i === 1 ? { ...s, error: { kind: "missingToken" as const, envNames: ["GITHUB_TOKEN"] } } : s,
    );
    mountBoard(root).update({ ...base, sources });
    expect(root.querySelector(".error")?.textContent).toContain("GITHUB_TOKEN");
  });

  it("取りきれていない取得元は、そのことを伝える", () => {
    const base = state();
    const sources = base.sources.map((s, i) => (i === 0 ? { ...s, incomplete: true } : s));
    mountBoard(root).update({ ...base, sources });
    expect(root.querySelector(".incomplete")?.textContent).toContain("取りきれていません");
    expect(root.querySelector(".incomplete")?.textContent).toContain("全部取り直す");
  });

  it("取りきれていなくて待つ分が分かるときは、あと n 分を伝える", () => {
    const base = state();
    const sources = base.sources.map((s, i) =>
      i === 0 ? { ...s, incomplete: true, incompleteWaitMinutes: 12 } : s,
    );
    mountBoard(root).update({ ...base, sources });
    expect(root.querySelector(".incomplete")?.textContent).toBe(
      "PROJ_A: 取りきれていません。あと 12 分ほど待って更新を押すか、全部取り直すを押してください",
    );
  });

  it("見せていない範囲の取得元の失敗は出さない", () => {
    const base = state({ scope: { kind: "service", service: "github" } });
    const sources = base.sources.map((s, i) =>
      i === 0 ? { ...s, error: { kind: "http" as const, status: 500 } } : s,
    );
    mountBoard(root).update({ ...base, sources });
    expect(root.querySelector(".error")).toBeNull();
  });
});

describe("ガントと一覧の切り替え(FR-007、SC-002)", () => {
  const gantt = () => [...root.querySelectorAll(".gantt-row .task-link")].map((c) => c.textContent);

  it("一覧から始め、ガントを選ぶと同じ課題が並び、メッセージは送らない", () => {
    let calls = 0;
    const board = mountBoard(root, {
      onRefresh: () => {
        calls += 1;
      },
    });
    board.update(state());
    expect(root.querySelector(".gantt")).toBeNull();
    root.querySelector<HTMLButtonElement>("button.view-gantt")?.click();
    expect(root.querySelector("table")).toBeNull();
    expect(gantt()).toEqual(["Backlog の課題", "GitHub の課題"]);
    expect(root.querySelectorAll(".gantt-bar")).toHaveLength(2);
    root.querySelector<HTMLButtonElement>("button.view-list")?.click();
    expect(titles()).toEqual(["Backlog の課題", "GitHub の課題"]);
    expect(calls).toBe(0);
  });

  it("ガントのタスクの横に取得元の名前を出し、始まる日がなければ期限だけの印にする", () => {
    const base = state();
    const first = { ...at(base.tasks, 0), start: null };
    const board = mountBoard(root);
    board.update({ ...base, tasks: [first, at(base.tasks, 1)] });
    root.querySelector<HTMLButtonElement>("button.view-gantt")?.click();
    expect(root.querySelector(".gantt-row .gantt-source")?.textContent).toBe("PROJ_A");
    expect(root.querySelectorAll(".gantt-due-only")).toHaveLength(1);
  });

  it("日付が1つもない課題は、棒を出さない", () => {
    const base = state();
    const bare = { ...at(base.tasks, 0), start: null, due: null };
    mountBoard(root).update({ ...base, tasks: [bare] });
    root.querySelector<HTMLButtonElement>("button.view-gantt")?.click();
    expect(root.querySelectorAll(".gantt-bar, .gantt-due-only")).toHaveLength(0);
    expect(gantt()).toEqual(["Backlog の課題"]);
  });

  it("切り替えても、サービスの印は残る。印を外すとガントからも消える", () => {
    const board = mountBoard(root);
    board.update(state());
    root.querySelector<HTMLButtonElement>("button.view-gantt")?.click();
    root.querySelector<HTMLInputElement>(".service-marks input")?.click();
    expect(gantt()).toEqual(["GitHub の課題"]);
  });

  it("ガントには課題だけを出し、PR と MR の数を案内する。0件なら案内しない(FR-010)", () => {
    const base = state();
    const pr = { ...at(base.tasks, 1), id: "pr1", kind: "pull_request" as const };
    const mr = { ...at(base.tasks, 1), id: "mr1", kind: "merge_request" as const, closed: true };
    const board = mountBoard(root);
    board.update({ ...base, tasks: [at(base.tasks, 0), pr, mr] });
    root.querySelector<HTMLButtonElement>("button.view-gantt")?.click();
    expect(gantt()).toEqual(["Backlog の課題"]);
    expect(root.querySelector(".branch-unlinked-note")?.textContent).toBe(
      "ほかの PR と MR は一覧に出ています(2件)",
    );
    board.update({ ...base, tasks: [at(base.tasks, 0)], openSeq: 9 });
    root.querySelector<HTMLButtonElement>("button.view-gantt")?.click();
    expect(root.querySelector(".branch-unlinked-note")).toBeNull();
  });

  it("状態が更新されても、選んだ形のまま", () => {
    const board = mountBoard(root);
    board.update(state());
    root.querySelector<HTMLButtonElement>("button.view-gantt")?.click();
    board.update(state());
    expect(root.querySelector(".gantt")).not.toBeNull();
  });

  it("assigneeTip は担当のセルの title 属性に入り、HTML として扱われない", () => {
    const tip = '<img src=x onerror="x()">';
    const s = state();
    mountBoard(root).update({
      ...s,
      tasks: s.tasks.map((t, i) => (i === 0 ? { ...t, assigneeTip: tip } : t)),
    });
    const cells = root.querySelectorAll("tbody tr td:nth-child(4)");
    expect(cells[0]?.getAttribute("title")).toBe(tip);
    expect(cells[1]?.hasAttribute("title")).toBe(false);
    expect(root.querySelector("img")).toBeNull();
  });
});

describe("イナズマ線(ガント)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // PC の今日は 2026-12-10
    vi.setSystemTime(new Date(2026, 11, 10, 12, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const withTasks = (specs: { title: string; due: string | null; closed?: boolean }[]) => {
    const base = state();
    const proto = at(base.tasks, 0);
    return {
      ...base,
      tasks: specs.map((spec, i) => ({
        ...proto,
        id: `t${String(i)}`,
        title: spec.title,
        start: null,
        due: spec.due,
        closed: spec.closed ?? false,
      })),
    };
  };
  const openGantt = (s: StateMessage) => {
    mountBoard(root).update(s);
    root.querySelector<HTMLButtonElement>("button.view-gantt")?.click();
  };
  const pairs = () =>
    (root.querySelector(".lightning-line polyline")?.getAttribute("points") ?? "")
      .split(" ")
      .filter((p) => p !== "");

  it("今日の縦線と、数値だけの座標のイナズマ線を出す(US1-1)", () => {
    openGantt(
      withTasks([
        { title: "遅れ", due: "2026-12-05" },
        { title: "期限内", due: "2026-12-20" },
        { title: "完了", due: "2026-12-02", closed: true },
      ]),
    );
    expect(root.querySelectorAll(".gantt-today")).toHaveLength(1);
    expect(root.querySelectorAll(".lightning-line")).toHaveLength(1);
    const points = pairs();
    expect(points).toHaveLength(3);
    for (const pair of points) expect(pair).toMatch(/^\d+(\.\d+)?,\d+(\.\d+)?$/);
    expect(root.querySelector(".lightning-line")?.outerHTML).not.toContain("NaN");
    expect(root.querySelector<HTMLElement>(".gantt-today")?.style.left).not.toContain("NaN");
  });

  it("遅れの行に「遅れ n 日」を出す(US1-1)", () => {
    openGantt(
      withTasks([
        { title: "遅れ", due: "2026-12-05" },
        { title: "期限内", due: "2026-12-20" },
      ]),
    );
    const late = [...root.querySelectorAll(".lightning-late")];
    expect(late.map((n) => n.textContent)).toEqual(["遅れ 5 日"]);
  });

  it("完了と期限が今日以降だけなら、遅れの文字は出ない(US1-2)", () => {
    openGantt(
      withTasks([
        { title: "今日", due: "2026-12-10" },
        { title: "期限内", due: "2026-12-20" },
        { title: "完了", due: "2026-12-02", closed: true },
      ]),
    );
    expect(root.querySelector(".lightning-late")).toBeNull();
    expect(root.querySelector(".lightning-line")).not.toBeNull();
  });

  it("n が 9999 を超えるときは「遅れ 9999 日以上」と出す", () => {
    openGantt(withTasks([{ title: "大昔", due: "1990-01-01" }]));
    expect(root.querySelector(".lightning-late")?.textContent).toBe("遅れ 9999 日以上");
  });

  it("値は HTML として解釈されない(innerHTML を使わない)", () => {
    openGantt(withTasks([{ title: '<img src=x onerror="x()">', due: "2026-12-05" }]));
    expect(root.querySelector("img")).toBeNull();
    const late = root.querySelector(".lightning-late");
    expect(late?.children).toHaveLength(0);
    expect(late?.textContent).toBe("遅れ 5 日");
  });

  it("サービスの印で隠した行は、線に含めない(Q4)", () => {
    const s = state();
    const late = (id: string, service: "backlog" | "github") => ({
      ...at(s.tasks, service === "backlog" ? 0 : 1),
      id,
      start: null,
      due: "2026-12-05",
    });
    openGantt({ ...s, tasks: [late("b", "backlog"), late("g", "github")] });
    expect(pairs()).toHaveLength(2);
    root.querySelector<HTMLInputElement>(".service-marks input")?.click();
    expect(pairs()).toHaveLength(1);
    expect(root.querySelectorAll(".lightning-late")).toHaveLength(1);
  });

  it("ガントに出るタスクが0件なら、線を描かない", () => {
    openGantt({ ...state(), tasks: [] });
    expect(root.querySelector(".gantt-today")).toBeNull();
    expect(root.querySelector(".lightning-line")).toBeNull();
  });

  it("期限なしの行は、線の座標に入らない(前後の点をそのまま結ぶ)", () => {
    openGantt(
      withTasks([
        { title: "遅れ", due: "2026-12-05" },
        { title: "期限なし", due: null },
        { title: "期限内", due: "2026-12-20" },
      ]),
    );
    expect(pairs()).toHaveLength(2);
  });
});

describe("イナズマ線の切り替え(US2、FR-008、FR-009、FR-011)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 10, 12, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const lateState = (): StateMessage => {
    const base = state();
    const proto = at(base.tasks, 0);
    return {
      ...base,
      tasks: [
        { ...proto, id: "a", start: null, due: "2026-12-05" },
        { ...proto, id: "b", start: null, due: "2026-12-20" },
      ],
    };
  };
  const toggle = () => root.querySelector<HTMLButtonElement>("button.lightning-toggle");
  const gantt = () => root.querySelector<HTMLButtonElement>("button.view-gantt")?.click();
  const list = () => root.querySelector<HTMLButtonElement>("button.view-list")?.click();
  const lineShown = () =>
    root.querySelector(".lightning-line") !== null &&
    root.querySelector(".lightning-late") !== null;

  it("切り替えはガントのときだけ出る", () => {
    mountBoard(root).update(lateState());
    expect(toggle()).toBeNull();
    gantt();
    expect(toggle()).not.toBeNull();
    list();
    expect(toggle()).toBeNull();
  });

  it("押すと線と遅れの文字が消え、今日の縦線と棒が残る。状態は文字で分かる", () => {
    mountBoard(root).update(lateState());
    gantt();
    expect(lineShown()).toBe(true);
    const before = toggle()?.textContent;
    toggle()?.click();
    expect(root.querySelector(".lightning-line")).toBeNull();
    expect(root.querySelector(".lightning-late")).toBeNull();
    expect(root.querySelectorAll(".gantt-today")).toHaveLength(1);
    expect(root.querySelectorAll(".gantt-bar, .gantt-due-only").length).toBe(2);
    expect(toggle()?.textContent).not.toBe(before);
    expect(toggle()?.textContent).not.toBe("");
    toggle()?.click();
    expect(lineShown()).toBe(true);
    expect(toggle()?.textContent).toBe(before);
  });

  it("一覧に切り替えても戻しても、状態が保たれる", () => {
    mountBoard(root).update(lateState());
    gantt();
    toggle()?.click();
    list();
    gantt();
    expect(root.querySelector(".lightning-line")).toBeNull();
    toggle()?.click();
    list();
    gantt();
    expect(lineShown()).toBe(true);
  });

  it("新しい状態を受けて描き直しても、状態が保たれる", () => {
    const board = mountBoard(root);
    board.update(lateState());
    gantt();
    toggle()?.click();
    board.update(lateState());
    expect(root.querySelector(".lightning-line")).toBeNull();
    expect(root.querySelectorAll(".gantt-today")).toHaveLength(1);
  });

  it("mountBoard を作り直すと、線の表示に戻る", () => {
    mountBoard(root).update(lateState());
    gantt();
    toggle()?.click();
    mountBoard(root).update(lateState());
    gantt();
    expect(lineShown()).toBe(true);
  });

  it("切り替えで postMessage も、ハンドラーも呼ばれない(FR-009)", () => {
    const post = vi.spyOn(window, "postMessage");
    const onRefresh = vi.fn();
    const onOpenTask = vi.fn();
    mountBoard(root, { onRefresh, onOpenTask }).update(lateState());
    gantt();
    toggle()?.click();
    toggle()?.click();
    expect(post).not.toHaveBeenCalled();
    expect(onRefresh).not.toHaveBeenCalled();
    expect(onOpenTask).not.toHaveBeenCalled();
  });
});

describe("課題の下の枝(US1、FR-012、FR-016)", () => {
  const withBranch = (over: Partial<StateMessage["tasks"][number]> = {}, strength = "body") => {
    const base = state();
    const pr = {
      ...at(base.tasks, 1),
      id: "pr1",
      kind: "pull_request" as const,
      title: "枝の PR",
      start: null,
      due: null,
      ...over,
    };
    return {
      ...base,
      tasks: [at(base.tasks, 0), pr],
      links: [{ issueId: "b1", branchId: "pr1", strength: strength as "body" | "comment" }],
    };
  };
  const open = (s: StateMessage) => {
    mountBoard(root).update(s);
    root.querySelector<HTMLButtonElement>("button.view-gantt")?.click();
  };

  it("枝の行の札は札の順の上から2つまでで、残りは「+n」。全部はツールチップと aria-label で分かる", () => {
    open(
      withBranch({
        status: "draft",
        review: { approval: "changes_requested", ci: "failure", conflict: true },
      }),
    );
    const badges = root.querySelector(".gantt-branch .branch-badges");
    expect([...(badges?.children ?? [])].map((c) => c.textContent)).toEqual(["競合", "CI ✗", "+2"]);
    const all = "競合、CI ✗、要修正、下書き";
    expect(badges?.getAttribute("title")).toBe(all);
    expect(badges?.getAttribute("aria-label")).toBe(all);
  });

  it("枝の行が課題の行のすぐ下に出る。アイコンは名前付きで、棒はない", () => {
    open(withBranch());
    const rows = [...root.querySelectorAll(".gantt-body > div")].map((r) => r.className);
    expect(rows.slice(0, 2)).toEqual(["gantt-row", "gantt-branch"]);
    const branch = root.querySelector(".gantt-branch");
    expect(branch?.textContent).toContain("枝の PR");
    const kind = branch?.querySelector(".icon-kind.git-pull-request");
    expect(kind?.getAttribute("title")).toBe("GitHub のプルリクエスト");
    expect(kind?.getAttribute("aria-label")).toBe("GitHub のプルリクエスト");
    const service = branch?.querySelector(".icon-service.github");
    expect(service?.getAttribute("title")).toBe("GitHub のプルリクエスト");
    expect(service?.getAttribute("aria-label")).toBe("GitHub のプルリクエスト");
    expect(branch?.querySelector(".gantt-bar, .gantt-due-only")).toBeNull();
    const badges = branch?.querySelector(".branch-badges");
    expect([...(badges?.children ?? [])].map((c) => c.textContent)).toEqual(["不明"]);
    expect(root.querySelector(".gantt-branch .branch-comment-note")).toBeNull();
  });

  it("Backlog の印はロゴではなく文字の「Backlog」で、名前は title と aria-label に持つ", () => {
    open(withBranch({ service: "backlog" }));
    const service = root.querySelector(".gantt-branch .icon-service.backlog");
    expect(service?.textContent).toBe("Backlog");
    expect(service?.getAttribute("aria-label")).toBe("Backlog のプルリクエスト");
    expect(service?.getAttribute("title")).toBe("Backlog のプルリクエスト");
    const github = withBranch();
    open(github);
    expect(root.querySelector(".gantt-branch .icon-service.github")?.textContent).toBe("");
  });

  it("MR のアイコンの名前は GitLab のマージリクエスト", () => {
    const s = withBranch({ kind: "merge_request", service: "gitlab", sourceKey: "gitlab:g/p" });
    const gitlab = {
      sourceKey: "gitlab:g/p",
      sourceLabel: "g/p",
      service: "gitlab" as const,
      fetchedAt: "2026-12-01T00:00:00Z",
      error: null,
    };
    open({ ...s, sources: [...s.sources, gitlab] });
    expect(root.querySelector(".gantt-branch .icon-kind")?.getAttribute("aria-label")).toBe(
      "GitLab のマージリクエスト",
    );
  });

  it("イナズマ線は枝の行の分も縦に数え、枝の行に点を持たない", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 25, 12, 0, 0));
    const s = withBranch();
    const g = { ...at(s.tasks, 0), id: "b2", title: "2つ目", due: "2026-12-10" };
    open({ ...s, tasks: [...s.tasks, g] });
    const points = (root.querySelector(".lightning-line polyline")?.getAttribute("points") ?? "")
      .split(" ")
      .map((p) => Number(p.split(",")[1]));
    expect(points).toEqual([0.5, 2.5]);
    expect(root.querySelector(".lightning-line")?.getAttribute("viewBox")).toBe("0 0 100 3");
    vi.useRealTimers();
  });

  it("題名と取得元の名前は textContent で入り、HTML にならない", () => {
    open(withBranch({ title: '<img src=x onerror="x()">', sourceLabel: "<b>x</b>" }));
    expect(root.querySelector(".gantt-branch")?.textContent).toContain('<img src=x onerror="x()">');
    expect(root.querySelector(".gantt-branch img")).toBeNull();
    expect(root.querySelector(".gantt-branch b")).toBeNull();
  });

  it("題名を押すと、id だけを渡す", () => {
    const ids: string[] = [];
    const board = mountBoard(root, { onOpenTask: (id) => ids.push(id) });
    board.update(withBranch());
    root.querySelector<HTMLButtonElement>("button.view-gantt")?.click();
    root.querySelector<HTMLButtonElement>(".gantt-branch button.task-link")?.click();
    expect(ids).toEqual(["pr1"]);
  });

  it("枝にならない PR と MR があれば、n 件の案内が出る。枝になれば出ない", () => {
    open(withBranch());
    expect(root.querySelector(".branch-unlinked-note")).toBeNull();
    const s = withBranch();
    open({ ...s, links: [] });
    expect(root.querySelector(".branch-unlinked-note")?.textContent).toBe(
      "ほかの PR と MR は一覧に出ています(1件)",
    );
    expect(root.querySelector(".gantt-branch")).toBeNull();
  });

  it("一覧の行には枝の行が出ない", () => {
    mountBoard(root).update(withBranch());
    expect(root.querySelector(".gantt-branch")).toBeNull();
  });
});

describe("コメントの表示(US2、FR-006、FR-007、FR-012)", () => {
  const linked = (strength: "body" | "comment") => {
    const base = state();
    const pr = {
      ...at(base.tasks, 1),
      id: "pr1",
      kind: "pull_request" as const,
      title: "枝の PR",
      start: null,
      due: null,
    };
    return {
      ...base,
      tasks: [at(base.tasks, 0), pr],
      links: [{ issueId: "b1", branchId: "pr1", strength }],
    };
  };
  const open = (s: StateMessage) => {
    mountBoard(root).update(s);
    root.querySelector<HTMLButtonElement>("button.view-gantt")?.click();
  };

  it("強さが comment の枝には「コメントで言及」が出て、body には出ない", () => {
    open(linked("comment"));
    expect(root.querySelector(".gantt-branch .branch-comment-note")?.textContent).toBe(
      "コメントで言及",
    );
    document.body.innerHTML = '<div id="root"></div>';
    root = document.getElementById("root") as HTMLElement;
    open(linked("body"));
    expect(root.querySelector(".gantt-branch .branch-comment-note")).toBeNull();
  });

  it("partial と failed の取得元ごとに comment-status-note が1行、同じ文で、エラーの欄とは別に出る", () => {
    const base = state();
    const sources = [
      { ...at(base.sources, 0), comments: "partial" as const },
      { ...at(base.sources, 1), comments: "failed" as const },
    ];
    mountBoard(root).update({ ...base, sources });
    const notes = [...root.querySelectorAll(".comment-status-note")].map((n) => n.textContent);
    expect(notes).toEqual([
      "PROJ_A: コメントを取りきれていません。もう一度更新を押すと、続きから読みます",
      "org/a: コメントを取りきれていません。もう一度更新を押すと、続きから読みます",
    ]);
    expect(root.querySelector(".error")).toBeNull();
  });

  it("rateLimited も、ほかと同じ案内を textContent で出す(docs/画面構成.md)", () => {
    const base = state();
    const sources = [
      { ...at(base.sources, 0), comments: "rateLimited" as const },
      at(base.sources, 1),
    ];
    mountBoard(root).update({ ...base, sources });
    expect(root.querySelector(".comment-status-note")?.textContent).toBe(
      "PROJ_A: コメントを取りきれていません。もう一度更新を押すと、続きから読みます",
    );
  });

  it("comments がない取得元には出さず、エラーがあっても別の欄に出る", () => {
    const base = state();
    const sources = [
      {
        ...at(base.sources, 0),
        error: { kind: "network" as const },
        comments: "failed" as const,
      },
      at(base.sources, 1),
    ];
    mountBoard(root).update({ ...base, sources });
    expect(root.querySelectorAll(".comment-status-note")).toHaveLength(1);
    expect(root.querySelectorAll(".error")).toHaveLength(1);
  });

  it("取得元の名前は文字として出し、要素にしない", () => {
    const base = state();
    const sources = [
      { ...at(base.sources, 0), sourceLabel: "<img src=x>", comments: "partial" as const },
      at(base.sources, 1),
    ];
    mountBoard(root).update({ ...base, sources });
    expect(root.querySelector(".comment-status-note img")).toBeNull();
    expect(root.querySelector(".comment-status-note")?.textContent).toContain("<img src=x>");
  });
});

// ---- 005: アイコンと札(FR-001〜FR-008、FR-017〜FR-021) ----

const PR_REVIEW = { approval: "none", ci: null, conflict: false } as const;

function pull(id: string, over: Record<string, unknown> = {}) {
  return {
    ...at(state().tasks, 1),
    id,
    kind: "pull_request" as const,
    title: id,
    status: "open",
    start: null,
    due: null,
    review: PR_REVIEW,
    ...over,
  } as StateMessage["tasks"][number];
}

function withTasks(tasks: StateMessage["tasks"], over: Partial<StateMessage> = {}): StateMessage {
  return { ...state(), tasks, ...over };
}

describe("サービスと種類のアイコン(US1、FR-001〜FR-003、FR-017)", () => {
  it("一覧の行に、サービスと種類のアイコンが名前つきで出る。Backlog は文字", () => {
    mountBoard(root).update(withTasks([pull("p1"), pull("p2", { service: "backlog" })]));
    const [first, second] = [...root.querySelectorAll("tbody tr")];
    const service = first?.querySelector(".icon-service.github");
    expect(service?.getAttribute("title")).toBe("GitHub のプルリクエスト");
    expect(service?.getAttribute("aria-label")).toBe("GitHub のプルリクエスト");
    expect(first?.querySelector(".icon-kind.git-pull-request")?.getAttribute("aria-label")).toBe(
      "GitHub のプルリクエスト",
    );
    expect(second?.querySelector(".icon-service.backlog")?.textContent).toBe("Backlog");
  });

  it("ガントの課題の行にも、同じアイコンが出る", () => {
    mountBoard(root).update(state());
    root.querySelector<HTMLButtonElement>("button.view-gantt")?.click();
    const row = root.querySelector(".gantt-row");
    expect(row?.querySelector(".icon-service")).not.toBeNull();
    expect(row?.querySelector(".icon-kind.issues")?.getAttribute("aria-label")).toBe(
      "Backlog の課題",
    );
  });

  it("固定の表にない種類は「不明」にし、値をクラスや属性に使わない", () => {
    const evil = '"><img src=x onerror=x()>';
    mountBoard(root).update(withTasks([pull("p1", { kind: evil })]));
    const kind = root.querySelector("tbody .icon-kind");
    expect(kind?.classList.contains("unknown")).toBe(true);
    expect(kind?.getAttribute("aria-label")).toBe("GitHub の不明な種類");
    expect(root.querySelector("tbody")?.innerHTML).not.toContain("onerror");
    expect(root.querySelector("img")).toBeNull();
  });
});

describe("PR/MR の札(US2、FR-004〜FR-008)", () => {
  const tagsOf = (row: Element | null | undefined) =>
    [...(row?.querySelectorAll(".tag") ?? [])].map((t) => t.textContent);

  it("題名の右に、下書き、承認、CI、競合の順で出す。文字は表のとおり", () => {
    const review = { approval: "approved", ci: "failure", conflict: true } as const;
    mountBoard(root).update(withTasks([pull("p1", { status: "draft", review })]));
    const row = root.querySelector("tbody tr");
    expect(tagsOf(row)).toEqual(["下書き", "承認済み", "CI ✗", "競合"]);
    const cell = row?.querySelector("td.title");
    expect([...(cell?.children ?? [])].map((c) => c.className.split(" ")[0])).toEqual([
      "title-main",
      "tags",
    ]);
  });

  it("札は button ではなく、押しても何も起きない", () => {
    let calls = 0;
    mountBoard(root, {
      onRefresh: () => (calls += 1),
      onOpenTask: () => (calls += 1),
    }).update(withTasks([pull("p1")]));
    const tag = root.querySelector(".tag") as HTMLElement;
    expect(tag.tagName).toBe("SPAN");
    expect(root.querySelector("button.tag")).toBeNull();
    tag.click();
    expect(calls).toBe(0);
  });

  it("塗りのクラスは、問題のある札(要修正、CI ✗、競合)だけ。不明は点線の枠だけ", () => {
    const problems = { approval: "changes_requested", ci: "failure", conflict: true } as const;
    const fine = { approval: "approved", ci: "success", conflict: false } as const;
    mountBoard(root).update(
      withTasks([
        pull("p1", { review: problems }),
        pull("p2", { review: fine }),
        pull("p3", { review: null }),
      ]),
    );
    const [a, b, c] = [...root.querySelectorAll("tbody tr")];
    const problem = (row: Element | undefined) =>
      [...(row?.querySelectorAll(".tag.tag-problem") ?? [])].map((t) => t.textContent);
    expect(problem(a)).toEqual(["要修正", "CI ✗", "競合"]);
    expect(problem(b)).toEqual([]);
    const unknown = c?.querySelector(".tag");
    expect(unknown?.textContent).toBe("不明");
    expect(unknown?.className).toContain("tag-dashed");
    expect(unknown?.className).not.toContain("tag-fill");
  });

  it("review が null なら、不明が1つだけ(下書きなら下書きも)", () => {
    mountBoard(root).update(withTasks([pull("p1", { review: null, status: "draft" })]));
    expect(tagsOf(root.querySelector("tbody tr"))).toEqual(["下書き", "不明"]);
  });

  it("課題とマージ済みと閉じたものには札がない", () => {
    mountBoard(root).update(
      withTasks([
        pull("i1", { kind: "issue" }),
        pull("m1", { status: "merged", closed: true }),
        pull("c1", { status: "closed", closed: true }),
      ]),
    );
    expect(root.querySelector(".tag")).toBeNull();
  });

  it("札は折り返す入れ物に入り、題名は要素にならない", () => {
    mountBoard(root).update(withTasks([pull("p1")]));
    expect(root.querySelector("td.title .tags")).not.toBeNull();
  });
});

describe("札の絞り込みと並び(US4、FR-019〜FR-021)", () => {
  const mixed = () =>
    withTasks([
      pull("ok", { review: { approval: "approved", ci: "success", conflict: false } }),
      pull("bad", { review: { approval: "none", ci: "failure", conflict: false } }),
      pull("clash", { review: { approval: "approved", ci: null, conflict: true } }),
      pull("issue", { kind: "issue", review: null }),
      pull("done", { status: "merged", closed: true }),
    ]);
  const tagButton = (label: string) =>
    [...root.querySelectorAll<HTMLButtonElement>(".tag-filter button")].find((b) =>
      b.textContent.startsWith(label),
    ) as HTMLButtonElement;

  it("上の帯に札9つのボタンと件数が出て、aria-pressed を持つ", () => {
    mountBoard(root).update(mixed());
    const buttons = [...root.querySelectorAll<HTMLButtonElement>(".tag-filter button")];
    expect(buttons).toHaveLength(9);
    expect(buttons.every((b) => b.getAttribute("aria-pressed") === "false")).toBe(true);
    expect(tagButton("競合").querySelector(".tag-count")?.textContent).toBe("1");
    expect(tagButton("承認済み").querySelector(".tag-count")?.textContent).toBe("2");
    expect(tagButton("下書き").querySelector(".tag-count")?.textContent).toBe("0");
  });

  it("選んだ札のどれかを持つ PR/MR だけを出し、課題とマージ済みは隠す。件数は変わらない", () => {
    mountBoard(root).update(mixed());
    tagButton("競合").click();
    tagButton("CI ✗").click();
    expect(titles()).toEqual(["bad", "clash"]);
    expect(tagButton("競合").getAttribute("aria-pressed")).toBe("true");
    expect(tagButton("承認済み").querySelector(".tag-count")?.textContent).toBe("2");
    tagButton("競合").click();
    tagButton("CI ✗").click();
    expect(titles()).toHaveLength(5);
  });

  it("0 件の札も選べて、結果が 0 件なら行が出ない", () => {
    mountBoard(root).update(mixed());
    tagButton("下書き").click();
    expect(root.querySelectorAll("tbody tr")).toHaveLength(0);
  });

  it("サービスの印との AND。件数は、印で見えているタスクだけを数える", () => {
    const base = mixed();
    const backlog = pull("b-pr", {
      service: "backlog",
      sourceKey: "backlog:b/PROJ_A",
      review: { approval: "approved", ci: null, conflict: false },
    });
    mountBoard(root).update({ ...base, tasks: [...base.tasks, backlog] });
    expect(tagButton("承認済み").querySelector(".tag-count")?.textContent).toBe("3");
    root.querySelector<HTMLInputElement>(".service-marks input")?.click();
    expect(tagButton("承認済み").querySelector(".tag-count")?.textContent).toBe("2");
    tagButton("承認済み").click();
    expect(titles()).toEqual(["ok", "clash"]);
  });

  it("並びを「札の順」にすると、一番上の札の順位で並び、札なしは最後。期限の順に戻せる", () => {
    mountBoard(root).update(mixed());
    const select = root.querySelector<HTMLSelectElement>("select.sort-select") as HTMLSelectElement;
    expect([...select.options].map((o) => o.value)).toEqual(["due", "tags"]);
    select.value = "tags";
    select.dispatchEvent(new Event("change"));
    expect(titles()).toEqual(["clash", "bad", "ok", "issue", "done"]);
    const again = root.querySelector<HTMLSelectElement>("select.sort-select") as HTMLSelectElement;
    expect(again.value).toBe("tags");
    again.value = "due";
    again.dispatchEvent(new Event("change"));
    expect(titles()).toEqual(["ok", "bad", "clash", "issue", "done"]);
  });

  it("絞り込みと並びでは、メッセージを送らない。ガントでは帯に出ない", () => {
    let calls = 0;
    mountBoard(root, { onRefresh: () => (calls += 1), onOpenTask: () => (calls += 1) }).update(
      mixed(),
    );
    tagButton("競合").click();
    expect(calls).toBe(0);
    root.querySelector<HTMLButtonElement>("button.view-gantt")?.click();
    expect(root.querySelector(".tag-filter")).toBeNull();
    expect(root.querySelector(".sort-select")).toBeNull();
  });

  it("パネルを開き直すと、絞り込みなし、期限の順に戻る", () => {
    const view = mountBoard(root);
    view.update(mixed());
    tagButton("競合").click();
    view.update({ ...mixed(), openSeq: 1 });
    expect(titles()).toHaveLength(5);
    expect(tagButton("競合").getAttribute("aria-pressed")).toBe("false");
  });

  it("同じ状態を受け直しても、選んだ札が残る", () => {
    const view = mountBoard(root);
    view.update(mixed());
    tagButton("競合").click();
    view.update(mixed());
    expect(titles()).toEqual(["clash"]);
  });
});

describe("ガントの枝の行の札(US5、FR-018)", () => {
  it("枝の行に、一覧と同じ文字の札が、札の順の上から2つと「+n」で出る", () => {
    const base = state();
    const review = { approval: "changes_requested", ci: "running", conflict: true } as const;
    const branch = pull("pr1", { review, status: "draft" });
    mountBoard(root).update({
      ...base,
      tasks: [at(base.tasks, 0), branch],
      links: [{ issueId: "b1", branchId: "pr1", strength: "body" }],
    });
    root.querySelector<HTMLButtonElement>("button.view-gantt")?.click();
    const tags = [...root.querySelectorAll(".gantt-branch .branch-badges .tag")];
    expect(tags.map((t) => t.textContent)).toEqual(["競合", "要修正", "+2"]);
    root.querySelector<HTMLButtonElement>("button.view-list")?.click();
    const listTags = [...root.querySelectorAll("tbody .tag")].map((t) => t.textContent);
    expect(listTags).toContain("要修正");
  });
});

describe("PR/MR の状態を読めなかった取得元のエラー行(FR-012)", () => {
  it("取得元ごとに1行、固定の文で出し、課題のエラーとは別にする", () => {
    const base = state();
    const sources = base.sources.map((s, i) =>
      i === 1 ? { ...s, reviewFailed: true, error: { kind: "http" as const, status: 500 } } : s,
    );
    mountBoard(root).update({ ...base, sources });
    const notes = [...root.querySelectorAll("p.review-status-note")].map((n) => n.textContent);
    expect(notes).toEqual([
      "org/a: 一部の PR と MR の状態を読めていません(「不明」と出ています)。もう一度更新を押してください",
    ]);
    expect(root.querySelectorAll("p.error")).toHaveLength(1);
  });

  it("取得元の名前は文字として出し、要素にしない", () => {
    const base = state();
    const evil = "<img src=x onerror=x()>";
    const sources = base.sources.map((s) => ({ ...s, sourceLabel: evil, reviewFailed: true }));
    mountBoard(root).update({ ...base, sources });
    expect(root.querySelector("img")).toBeNull();
  });
});

describe("バーンダウンチャートの描画(US1、FR-002〜FR-005、FR-007、FR-009〜FR-011)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // PC の今日は 2026-12-10
    vi.setSystemTime(new Date(2026, 11, 10, 12, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  interface Spec {
    start?: string | null;
    due?: string | null;
    closed?: boolean;
    closedAt?: string | null;
    kind?: "issue" | "pull_request";
    updatedAt?: string;
    service?: "backlog" | "github";
  }

  const withIssues = (specs: Spec[]): StateMessage => {
    const base = state();
    const proto = at(base.tasks, 0);
    return {
      ...base,
      tasks: specs.map((spec, i) => ({
        ...proto,
        id: `t${String(i)}`,
        title: `課題 ${String(i)}`,
        kind: spec.kind ?? "issue",
        service: spec.service ?? "github",
        start: spec.start ?? null,
        due: spec.due ?? null,
        closed: spec.closed ?? false,
        closedAt: spec.closedAt ?? null,
        updatedAt: spec.updatedAt ?? "2026-12-01T00:00:00Z",
      })),
    };
  };
  const openBurndown = (s: StateMessage) => {
    const board = mountBoard(root);
    board.update(s);
    root.querySelector<HTMLButtonElement>("button.view-burndown")?.click();
    return board;
  };
  const points = (selector: string): number[][] =>
    (root.querySelector(selector)?.getAttribute("points") ?? "")
      .split(" ")
      .filter((p) => p !== "")
      .map((p) => p.split(",").map(Number));

  const period = { start: "2026-12-01", due: "2026-12-20" };

  it("「バーンダウン」のボタンがあり、選ぶと一覧と表を出さずに SVG を出す", () => {
    openBurndown(withIssues([{ ...period }]));
    const button = root.querySelector<HTMLButtonElement>("button.view-burndown");
    expect(button?.textContent).toBe("バーンダウン");
    expect(button?.disabled).toBe(true);
    expect(root.querySelector("table")).toBeNull();
    expect(root.querySelector(".gantt")).toBeNull();
    expect(root.querySelector("svg.burndown-chart")).not.toBeNull();
    // 一覧の札の操作とガントのイナズマ線の操作は出さない
    expect(root.querySelector(".tag-controls")).toBeNull();
    expect(root.querySelector(".lightning-toggle")).toBeNull();
  });

  it("実線(太い)と理想の線(破線)を折れ線で描き、凡例に文字で「実際の残り」と「理想」を出す", () => {
    openBurndown(
      withIssues([{ ...period }, { closed: true, closedAt: "2026-12-05" }, { ...period }]),
    );
    const actual = root.querySelector(".burndown-actual");
    const ideal = root.querySelector(".burndown-ideal");
    expect(actual?.tagName.toLowerCase()).toBe("polyline");
    expect(ideal?.tagName.toLowerCase()).toBe("polyline");
    expect(ideal?.getAttribute("stroke-dasharray")).not.toBeNull();
    expect(actual?.getAttribute("stroke-dasharray")).toBeNull();
    const legend = root.querySelector(".burndown-legend")?.textContent ?? "";
    expect(legend).toContain("実際の残り");
    expect(legend).toContain("理想");
  });

  it("実線は今日(12-10)で止まり、理想の線は期間の最後(12-20)まで続く", () => {
    openBurndown(withIssues([{ ...period }, { ...period }]));
    // 期間は 20 日。実線は 12-01〜12-10 の 10 点、理想は 20 点
    expect(points(".burndown-actual")).toHaveLength(10);
    expect(points(".burndown-ideal")).toHaveLength(20);
    const lastActual = at(points(".burndown-actual"), 9);
    const lastIdeal = at(points(".burndown-ideal"), 19);
    expect(lastActual[0]).toBeLessThan(lastIdeal[0] ?? 0);
  });

  it("縦軸は 0 から総件数。残りが減ると実線の y が大きく(下に)なる", () => {
    openBurndown(withIssues([{ ...period }, { closed: true, closedAt: "2026-12-05" }]));
    const line = points(".burndown-actual");
    expect(at(line, 0)[1]).toBeLessThan(at(line, 9)[1] ?? 0);
    // 理想の最後は 0 で、実線の最初(総件数)より下
    expect(at(points(".burndown-ideal"), 19)[1]).toBeGreaterThan(at(line, 0)[1] ?? 0);
  });

  it("今日が最初の日より前なら、実線を出さず、理想の線だけ出す。読み上げもそう言う", () => {
    openBurndown(withIssues([{ start: "2026-12-15", due: "2026-12-20" }]));
    expect(root.querySelector(".burndown-actual")).toBeNull();
    expect(root.querySelector(".burndown-ideal")).not.toBeNull();
    expect(root.querySelector("svg")?.getAttribute("aria-label")).toContain("理想の線だけ");
  });

  it("SVG に role=img と、期間、総件数、今日の残りを言う1文の aria-label を付ける", () => {
    openBurndown(withIssues([{ ...period }, { closed: true, closedAt: "2026-12-05" }]));
    const svg = root.querySelector("svg.burndown-chart");
    expect(svg?.getAttribute("role")).toBe("img");
    const label = svg?.getAttribute("aria-label") ?? "";
    expect(label).toContain("2026-12-01");
    expect(label).toContain("2026-12-20");
    expect(label).toContain("総件数 2 件");
    expect(label).toContain("今日の残り 1 件");
  });

  it("みなした課題があるときだけ注記を出す(件数つき)", () => {
    openBurndown(
      withIssues([
        { ...period, closed: true },
        { closed: true },
        { closed: true, closedAt: "2026-12-02" },
      ]),
    );
    expect(root.querySelector(".burndown-note")?.textContent).toBe(
      "完了日が取れないため、最後に更新された日に完了したとみなした課題: 2件",
    );
  });

  it("みなした課題がなければ注記を出さない", () => {
    openBurndown(withIssues([{ ...period }, { closed: true, closedAt: "2026-12-02" }]));
    expect(root.querySelector(".burndown-note")).toBeNull();
  });

  it.each([
    ["課題がない", [], "課題がありません"],
    [
      "期限のある課題がない",
      [{ start: "2026-12-01" }],
      "期限のある課題がないため、期間が決まりません",
    ],
    [
      "期間が長すぎる",
      [{ start: "2000-01-01", due: "2026-12-20" }],
      "期間が3,660日を超えるため、チャートを出しません",
    ],
  ] as [string, Spec[], string][])(
    "%sときは、チャートの代わりに理由を出す",
    (_name, specs, text) => {
      openBurndown(withIssues(specs));
      expect(root.querySelector("svg.burndown-chart")).toBeNull();
      expect(root.querySelector(".burndown-none")?.textContent).toBe(text);
    },
  );

  it("PR は数えない。課題だけのチャートと同じ点になる", () => {
    openBurndown(withIssues([{ ...period }, { ...period, kind: "pull_request", closed: true }]));
    expect(root.querySelector("svg")?.getAttribute("aria-label")).toContain("総件数 1 件");
  });

  it("外から来る文字は HTML にしない。注記と読み上げに題名や日付の文字を入れず、SVG の属性は数値だけ(FR-011)", () => {
    const evil = '<script>alert(1)</script><img src=x onerror="x()">';
    const base = withIssues([{ ...period, closed: true }]);
    const task = {
      ...at(base.tasks, 0),
      title: evil,
      status: evil,
      sourceLabel: evil,
      closedAt: evil,
      updatedAt: evil,
    };
    openBurndown({ ...base, tasks: [task, { ...task, id: "t9", start: evil, due: "2026-12-20" }] });
    expect(root.querySelector("script")).toBeNull();
    expect(root.querySelector("img")).toBeNull();
    expect(root.innerHTML).not.toContain("onerror");
    const svg = root.querySelector("svg.burndown-chart");
    expect(svg).not.toBeNull();
    const fixed = new Set(["class", "role", "aria-label", "stroke-dasharray", "text-anchor"]);
    for (const node of root.querySelectorAll("svg, svg *")) {
      for (const attr of node.getAttributeNames()) {
        if (fixed.has(attr) || attr === "xmlns") continue;
        expect(node.getAttribute(attr), `${node.tagName} ${attr}`).toMatch(
          /^[\d\s.,-]*$|^(none|currentColor)$|^0 0 [\d.]+ [\d.]+$/,
        );
      }
    }
  });

  it("サービスの印を外すと、見えている課題だけで数え直す。メッセージは送らない", () => {
    let calls = 0;
    const board = mountBoard(root, {
      onRefresh: () => {
        calls += 1;
      },
    });
    board.update(
      withIssues([
        { ...period, service: "github" },
        { ...period, service: "backlog" },
      ]),
    );
    root.querySelector<HTMLButtonElement>("button.view-burndown")?.click();
    expect(root.querySelector("svg")?.getAttribute("aria-label")).toContain("総件数 2 件");
    // 印は Backlog、GitHub の順。Backlog を外す
    const box = root.querySelectorAll<HTMLInputElement>(".service-marks input[type=checkbox]");
    at([...box], 0).click();
    expect(root.querySelector("svg")?.getAttribute("aria-label")).toContain("総件数 1 件");
    expect(root.querySelector("button.view-burndown")?.hasAttribute("disabled")).toBe(true);
    expect(calls).toBe(0);
  });

  it("一覧とガントに戻れる", () => {
    openBurndown(withIssues([{ ...period }]));
    root.querySelector<HTMLButtonElement>("button.view-list")?.click();
    expect(root.querySelector("svg.burndown-chart")).toBeNull();
    expect(root.querySelector("table")).not.toBeNull();
    root.querySelector<HTMLButtonElement>("button.view-burndown")?.click();
    root.querySelector<HTMLButtonElement>("button.view-gantt")?.click();
    expect(root.querySelector(".burndown")).toBeNull();
    expect(root.querySelector(".gantt")).not.toBeNull();
  });
});

describe("パネルを開いた直後の見せ方(docs/機能-見せ方の切り替え.md)", () => {
  it("開いた直後はガントチャートで、一覧の表は出さない", () => {
    mountBoardRaw(root).update(state());
    expect(root.querySelector(".gantt")).not.toBeNull();
    expect(root.querySelector("table")).toBeNull();
    expect(root.querySelector<HTMLButtonElement>("button.view-gantt")?.disabled).toBe(true);
    expect(root.querySelector<HTMLButtonElement>("button.view-list")?.disabled).toBe(false);
  });

  it("バーンダウンを選んでも、開き直す(新しく描く)とガントチャートに戻る", () => {
    mountBoardRaw(root).update(state());
    root.querySelector<HTMLButtonElement>("button.view-burndown")?.click();
    expect(root.querySelector(".burndown")).not.toBeNull();
    document.body.innerHTML = '<div id="root"></div>';
    root = document.getElementById("root") as HTMLElement;
    mountBoardRaw(root).update(state());
    expect(root.querySelector(".gantt")).not.toBeNull();
  });
});
