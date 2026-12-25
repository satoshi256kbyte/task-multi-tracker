// 課題の画面の描画。文字は textContent で入れ、innerHTML は使わない(FR-013、docs/セキュリティ.md)。
import { describeSourceError } from "../core/errors";
import { ganttEntries } from "../core/branches";
import type { GanttEntry } from "../core/branches";
import { ganttLayout } from "../core/gantt";
import { lightning } from "../core/lightning";
import { reviewFailedNote } from "../core/messages";
import type { SourceStatus, StateMessage, TaskView } from "../core/messages";
import { sortTasksByTags } from "../core/sort";
import {
  ALL_TAGS,
  branchTags,
  countTags,
  deriveTags,
  matchesTags,
  tagRank,
  TAG_LABELS,
} from "../core/tags";
import type { Tag } from "../core/tags";
import type { Service, TaskKind } from "../core/types";
import { applyFilter, initialFilter, lastRefreshed, visibleSources } from "../core/view-state";
import type { ViewFilter } from "../core/view-state";

const SERVICE_NAMES: Record<Service, string> = {
  backlog: "Backlog",
  github: "GitHub",
  gitlab: "GitLab",
};

/** PR と MR の状態で、そのまま出してよい語(FR-005)。これ以外は「不明」で出す */
const KNOWN_PULL_STATUSES: ReadonlySet<string> = new Set([
  "opened",
  "closed",
  "locked",
  "open",
  "draft",
]);

/** 課題は元のサービスの言葉のまま。PR と MR は、`merged` を「マージ済み」、未知の値を「不明」にする */
function statusLabel(task: Pick<TaskView, "kind" | "status">): string {
  if (task.kind === "issue") return task.status;
  if (task.status === "merged") return "マージ済み";
  return KNOWN_PULL_STATUSES.has(task.status) ? task.status : "不明";
}

const COLUMNS = ["タスク", "取得元", "状態", "担当", "開始日", "期限"] as const;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== undefined) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function cell(row: HTMLElement, text: string, className?: string): void {
  row.append(el("td", className, text));
}

/** 題名を押すと、id だけを渡して元のサービスで開く(URL は持たない。FR-009) */
function titleButton(task: TaskView, onOpen: (id: string) => void): HTMLElement {
  const button = el("button", "task-link", task.title);
  button.addEventListener("click", () => {
    onOpen(task.id);
  });
  return button;
}

/** 札の見た目の分類(docs/画面構成.md の表)。塗り、枠だけ、点線の枠だけ。問題のある札は強い色 */
const TAG_STYLE: Record<Tag, string> = {
  draft: "tag-outline",
  approved: "tag-fill",
  changes_requested: "tag-fill tag-problem",
  unapproved: "tag-outline",
  unknown: "tag-dashed",
  ci_success: "tag-fill",
  ci_failure: "tag-fill tag-problem",
  ci_running: "tag-fill",
  conflict: "tag-fill tag-problem",
};

/** 札を作る。文字とクラスは固定の表から選び、外から来た値は使わない(FR-017) */
function tagNodes(task: TaskView): HTMLElement[] {
  return deriveTags(task).map(tagNode);
}

function tagNode(tag: Tag): HTMLElement {
  return el("span", `tag tag-${tag} ${TAG_STYLE[tag]}`, TAG_LABELS[tag]);
}

/** 枝の行は高さが決まっているので、札の順の上から2つまで。残りは「+n」、全部はツールチップと読み上げで */
function branchBadges(task: TaskView): HTMLElement {
  const badges = el("span", "branch-badges");
  const { shown, hidden } = branchTags(task);
  badges.append(...shown.map(tagNode));
  if (hidden > 0) badges.append(el("span", "tag tag-more tag-outline", `+${String(hidden)}`));
  const all = [...deriveTags(task)].sort((a, b) => tagRank(a) - tagRank(b));
  if (all.length > 0) {
    const label = all.map((tag) => TAG_LABELS[tag]).join("、");
    badges.title = label;
    badges.setAttribute("aria-label", label);
  }
  return badges;
}

function taskRow(task: TaskView, onOpen: (id: string) => void): HTMLElement {
  const row = el("tr", task.closed ? "closed" : undefined);
  const title = el("td", "title");
  const main = el("span", "title-main");
  main.append(...icons(task), titleButton(task, onOpen));
  title.append(main);
  const tags = tagNodes(task);
  if (tags.length > 0) {
    const box = el("span", "tags");
    box.append(...tags);
    title.append(box);
  }
  row.append(title);
  cell(row, task.sourceLabel);
  cell(row, statusLabel(task));
  const assignee = el("td", undefined, task.assigneeName ?? "");
  if (task.assigneeTip !== null) assignee.title = task.assigneeTip;
  row.append(assignee);
  cell(row, task.start ?? "");
  cell(row, task.due ?? "");
  return row;
}

function taskTable(tasks: readonly TaskView[], onOpen: (id: string) => void): HTMLElement {
  const table = el("table");
  const head = el("tr");
  for (const name of COLUMNS) head.append(el("th", undefined, name));
  const thead = el("thead");
  thead.append(head);
  table.append(thead);
  const body = el("tbody");
  for (const task of tasks) body.append(taskRow(task, onOpen));
  table.append(body);
  return table;
}

const SVG_NS = "http://www.w3.org/2000/svg";
const MAX_LATE_DAYS = 9999;

/** PC の今日を YYYY-MM-DD にする(research R-02) */
function todayText(): string {
  const now = new Date();
  const two = (n: number): string => String(n).padStart(2, "0");
  return `${String(now.getFullYear())}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** 数値だけを属性や文字に使うため、0〜100 に収める。NaN は 0 にする(FR-010) */
function percentText(value: number): string {
  return String(Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0);
}

function lateText(days: number): string {
  const n = Number.isFinite(days) ? Math.max(1, Math.floor(days)) : 1;
  return n > MAX_LATE_DAYS ? `遅れ ${String(MAX_LATE_DAYS)} 日以上` : `遅れ ${String(n)} 日`;
}

/** 行をまたぐ折れ線。横は 0〜100、縦は行の番号(行の高さは同じ)。ガントに出ている行だけを結ぶ */
function lightningSvg(coords: readonly { x: number; row: number }[], rows: number): SVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "lightning-line");
  svg.setAttribute("viewBox", `0 0 100 ${String(rows)}`);
  svg.setAttribute("preserveAspectRatio", "none");
  const line = document.createElementNS(SVG_NS, "polyline");
  line.setAttribute(
    "points",
    coords.map((c) => `${percentText(c.x)},${String(c.row + 0.5)}`).join(" "),
  );
  line.setAttribute("fill", "none");
  line.setAttribute("vector-effect", "non-scaling-stroke");
  svg.append(line);
  return svg;
}

const KIND_FULL_NAMES: Record<TaskKind, string> = {
  issue: "課題",
  pull_request: "プルリクエスト",
  merge_request: "マージリクエスト",
};

/**
 * サービスと種類の2つのアイコン。画像は同梱したファイルだけで、名前を title と aria-label に持つ(FR-001、FR-002)。
 * 固定の表にない値は「不明」にし、値をクラスや属性に使わない(FR-017)
 */
function icons(task: Pick<TaskView, "service" | "kind">): HTMLElement[] {
  const serviceKnown = Object.hasOwn(SERVICE_NAMES, task.service);
  const kindKnown = Object.hasOwn(KIND_FULL_NAMES, task.kind);
  const name = `${serviceKnown ? SERVICE_NAMES[task.service] : "不明なサービス"} の${kindKnown ? KIND_FULL_NAMES[task.kind] : "不明な種類"}`;
  const kindClass = !kindKnown ? "unknown" : task.kind === "issue" ? "issues" : "git-pull-request";
  const classes = [
    `icon-service ${serviceKnown ? task.service : "unknown"}`,
    `icon-kind ${kindClass}`,
  ];
  return classes.map((className) => {
    const icon = el("span", className);
    icon.setAttribute("role", "img");
    icon.title = name;
    icon.setAttribute("aria-label", name);
    // Backlog はロゴを使わず、文字で出す(docs/画面構成.md)
    if (className === "icon-service backlog") icon.textContent = "Backlog";
    return icon;
  });
}

function branchRow(
  entry: Extract<GanttEntry, { kind: "branch" }>,
  onOpen: (id: string) => void,
): HTMLElement {
  const task = entry.task;
  const row = el("div", "gantt-branch");
  const title = el("span", "gantt-title");
  title.append(...icons(task), titleButton(task, onOpen));
  if (entry.strength === "comment")
    title.append(el("span", "branch-comment-note", "コメントで言及"));
  title.append(branchBadges(task));
  row.append(title, el("span", "gantt-source", task.sourceLabel), el("span"));
  return row;
}

function ganttChart(
  state: StateMessage,
  filter: ViewFilter,
  onOpen: (id: string) => void,
  showLine: boolean,
): HTMLElement {
  // PR と MR は期限がないので棒は出さず、つながった課題の下に枝の行で出す(FR-010)
  const { entries, unlinked } = ganttEntries(state.tasks, state.links, filter);
  const tasks = entries.flatMap((e) => (e.kind === "issue" ? [e.task] : []));
  const layout = ganttLayout(tasks);
  const line = lightning(todayText(), tasks, layout);
  const chart = el("div", "gantt");
  if (unlinked > 0) {
    chart.append(
      el("p", "branch-unlinked-note", `ほかの PR と MR は一覧に出ています(${String(unlinked)}件)`),
    );
  }
  if (layout.from !== null && layout.to !== null) {
    chart.append(el("div", "gantt-range", `${layout.from} 〜 ${layout.to}`));
  }
  const body = el("div", "gantt-body");
  // イナズマ線の縦の位置は、枝の行も数えた行の番号で測る
  const lineRows: { x: number; row: number }[] = [];
  let index = 0;
  entries.forEach((entry, rowNumber) => {
    if (entry.kind === "branch") {
      body.append(branchRow(entry, onOpen));
      return;
    }
    const task = entry.task;
    const row = el("div", task.closed ? "gantt-row closed" : "gantt-row");
    const title = el("span", "gantt-title");
    title.append(...icons(task), titleButton(task, onOpen));
    row.append(title);
    row.append(el("span", "gantt-source", task.sourceLabel));
    const track = el("span", "gantt-track");
    const place = layout.rows[index];
    const point = line.points[index];
    if (point !== undefined && point.kind !== "none") {
      lineRows.push({ x: point.percent, row: rowNumber });
    }
    if (place !== undefined && place.kind !== "none") {
      const bar = el(
        "span",
        `${place.kind === "bar" ? "gantt-bar" : "gantt-due-only"} ${task.service}`,
      );
      bar.style.left = `${String(place.left)}%`;
      bar.style.width = `${String(place.width)}%`;
      bar.title = `${task.start ?? ""} 〜 ${task.due ?? ""}`;
      track.append(bar);
      if (showLine && point?.kind === "late") {
        const late = el("span", "lightning-late", lateText(point.lateDays));
        const end = place.left + place.width;
        // 右端に近いときは、棒の左に出して、はみ出さないようにする
        if (end > 70) late.style.right = `${percentText(100 - place.left)}%`;
        else late.style.left = `${percentText(end)}%`;
        track.append(late);
      }
    }
    row.append(track);
    body.append(row);
    index += 1;
  });
  const overlay = el("div", "gantt-overlay");
  if (layout.from !== null) {
    const today = el("div", "gantt-today");
    today.style.left = `${percentText(line.todayPercent)}%`;
    overlay.append(today);
    if (showLine && lineRows.length > 0) overlay.append(lightningSvg(lineRows, entries.length));
  }
  body.append(overlay);
  chart.append(body);
  return chart;
}

export interface Board {
  update(state: StateMessage): void;
}

export interface BoardHandlers {
  /** 更新ボタンが押された。拡張機能へ refresh を送る */
  onRefresh?: () => void;
  /** 題名が押された。拡張機能へ openTask を id だけで送る */
  onOpenTask?: (id: string) => void;
}

/** コメントを取りきれていない取得元ごとの案内。partial も failed も同じ文(docs/画面構成.md) */
function commentStatusLines(sources: readonly SourceStatus[]): HTMLElement[] {
  return sources.flatMap((source) =>
    source.comments === undefined
      ? []
      : [
          el(
            "p",
            "comment-status-note",
            `${source.sourceLabel}: コメントを取りきれていません。もう一度更新を押すと、続きから読みます`,
          ),
        ],
  );
}

/** PR と MR の状態を読めなかった取得元ごとに1行。課題のエラーとコメントの行とは別(FR-012) */
function reviewStatusLines(sources: readonly SourceStatus[]): HTMLElement[] {
  return sources.flatMap((source) =>
    source.reviewFailed === true
      ? [el("p", "review-status-note", reviewFailedNote(source.sourceLabel))]
      : [],
  );
}

/** 失敗した取得元ごとに1行。文は種類から作り、URL は持たない(FR-014、FR-015) */
function problemLines(sources: readonly SourceStatus[]): HTMLElement[] {
  const lines: HTMLElement[] = [];
  for (const source of sources) {
    if (source.error !== null) {
      lines.push(
        el("p", "error", describeSourceError({ sourceLabel: source.sourceLabel, ...source.error })),
      );
    }
    if (source.incomplete === true) {
      lines.push(
        el(
          "p",
          "incomplete",
          source.incompleteWaitMinutes === undefined
            ? `${source.sourceLabel}: 取りきれていません。全部取り直すを押すと、最後まで取れます`
            : `${source.sourceLabel}: 取りきれていません。あと ${String(source.incompleteWaitMinutes)} 分ほど待って更新を押すか、全部取り直すを押してください`,
        ),
      );
    }
  }
  return [...lines, ...commentStatusLines(sources), ...reviewStatusLines(sources)];
}

/** 画面を root に描く。サービスの印と「案件の全部を見る」は、この中だけで動かし、通信しない(FR-007、FR-019) */
export function mountBoard(root: HTMLElement, handlers: BoardHandlers = {}): Board {
  let current: StateMessage | null = null;
  let currentKey = "";
  let filter: ViewFilter = { services: [], sourceKey: null };
  let mode: "list" | "gantt" = "list";
  // 保存しない。パネルを開き直すと true に戻る(FR-011)
  let showLine = true;
  // 札の絞り込みと並び。保存しない。パネルを開き直すと、絞り込みなし、期限の順に戻る(FR-021)
  const selectedTags = new Set<Tag>();
  let sortMode: "due" | "tags" = "due";

  function render(state: StateMessage): void {
    const sources = visibleSources(state.sources, filter);
    const visible = applyFilter(state.tasks, filter);
    // 札の絞り込みと並びは、一覧のときだけ(FR-021)。件数は、サービスの印で見えているタスクから数える
    const listed = visible.filter((task) => matchesTags(task, selectedTags));
    let tasks = visible;
    if (mode === "list") tasks = sortMode === "tags" ? sortTasksByTags(listed) : listed;
    const refreshed = lastRefreshed(sources);

    const header = el("header");
    header.append(el("h1", undefined, state.projectName));
    if (filter.sourceKey === null) {
      header.append(marks(state));
    } else {
      const button = el("button", "show-all", "案件の全部を見る");
      button.addEventListener("click", () => {
        filter = initialFilter({ kind: "project" }, state.sources);
        render(state);
      });
      header.append(button);
    }
    header.append(modeButtons(state));
    if (mode === "list") header.append(tagControls(state, countTags(visible)));
    if (mode === "gantt") {
      const toggle = el(
        "button",
        "lightning-toggle",
        showLine ? "イナズマ線: 表示中" : "イナズマ線: 非表示",
      );
      toggle.addEventListener("click", () => {
        showLine = !showLine;
        render(state);
      });
      header.append(toggle);
    }
    const updated =
      refreshed === null
        ? "未取得の取得元があります"
        : `最終更新: ${new Date(refreshed).toLocaleString("ja-JP")}`;
    header.append(el("div", "last-updated", updated));
    const refresh = el("button", "refresh", state.refreshing ? "更新中…" : "更新");
    refresh.disabled = state.refreshing;
    refresh.addEventListener("click", () => {
      handlers.onRefresh?.();
    });
    header.append(refresh);

    const children: HTMLElement[] = [header, ...problemLines(sources)];
    if (tasks.length > 0) {
      const onOpen = (id: string): void => {
        handlers.onOpenTask?.(id);
      };
      children.push(
        mode === "gantt" ? ganttChart(state, filter, onOpen, showLine) : taskTable(tasks, onOpen),
      );
    } else {
      const text =
        refreshed === null
          ? "課題がまだありません。更新を押してください。"
          : "見せる課題はありません。";
      children.push(el("p", "empty", text));
    }
    root.replaceChildren(...children);
  }

  function tagControls(state: StateMessage, counts: Record<Tag, number>): HTMLElement {
    const box = el("div", "tag-controls");
    const filterBox = el("div", "tag-filter");
    for (const tag of ALL_TAGS) {
      const button = el("button", `tag-filter-button tag-${tag}`, TAG_LABELS[tag]);
      button.setAttribute("aria-pressed", String(selectedTags.has(tag)));
      button.append(el("span", "tag-count", String(counts[tag])));
      button.addEventListener("click", () => {
        if (selectedTags.has(tag)) selectedTags.delete(tag);
        else selectedTags.add(tag);
        render(state);
      });
      filterBox.append(button);
    }
    const select = el("select", "sort-select");
    for (const [value, label] of [
      ["due", "期限の順"],
      ["tags", "札の順"],
    ] as const) {
      const option = el("option", undefined, label);
      option.value = value;
      select.append(option);
    }
    select.value = sortMode;
    select.addEventListener("change", () => {
      sortMode = select.value === "tags" ? "tags" : "due";
      render(state);
    });
    box.append(filterBox, select);
    return box;
  }

  function modeButtons(state: StateMessage): HTMLElement {
    const box = el("div", "view-modes");
    for (const [value, className, label] of [
      ["list", "view-list", "一覧"],
      ["gantt", "view-gantt", "ガント"],
    ] as const) {
      const button = el("button", className, label);
      button.disabled = mode === value;
      button.addEventListener("click", () => {
        mode = value;
        render(state);
      });
      box.append(button);
    }
    return box;
  }

  function marks(state: StateMessage): HTMLElement {
    const box = el("div", "service-marks");
    const services = initialFilter({ kind: "project" }, state.sources).services;
    for (const service of services) {
      const label = el("label", `service-mark ${service}`);
      const input = el("input");
      input.type = "checkbox";
      input.checked = filter.services.includes(service);
      input.addEventListener("change", () => {
        filter = {
          ...filter,
          services: services.filter((s) =>
            s === service ? input.checked : filter.services.includes(s),
          ),
        };
        render(state);
      });
      label.append(input, document.createTextNode(SERVICE_NAMES[service]));
      box.append(label);
    }
    return box;
  }

  return {
    update(state) {
      const key = `${state.projectName}\u0000${JSON.stringify(state.scope)}\u0000${String(state.openSeq ?? 0)}`;
      if (key !== currentKey) {
        currentKey = key;
        filter = initialFilter(state.scope, state.sources);
        selectedTags.clear();
        sortMode = "due";
      }
      current = state;
      render(current);
    },
  };
}
