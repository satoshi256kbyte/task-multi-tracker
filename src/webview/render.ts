// 課題の画面の描画。文字は textContent で入れ、innerHTML は使わない(FR-013、docs/セキュリティ.md)。
import { describeSourceError } from "../core/errors";
import { ganttLayout, ganttTasks, requestCount } from "../core/gantt";
import { lightning } from "../core/lightning";
import type { SourceStatus, StateMessage, TaskView } from "../core/messages";
import type { Service, TaskKind } from "../core/types";
import { applyFilter, initialFilter, lastRefreshed, visibleSources } from "../core/view-state";
import type { ViewFilter } from "../core/view-state";

const SERVICE_NAMES: Record<Service, string> = {
  backlog: "Backlog",
  github: "GitHub",
  gitlab: "GitLab",
};

const KIND_NAMES: Record<TaskKind, string> = {
  issue: "課題",
  pull_request: "PR",
  merge_request: "MR",
};

/** PR と MR の状態で、そのまま出してよい語(FR-005)。これ以外は「不明」で出す */
const KNOWN_PULL_STATUSES: ReadonlySet<string> = new Set([
  "opened",
  "closed",
  "locked",
  "open",
  "draft",
]);

/** 種類の文字は、色だけに頼らず文字で出す(FR-008)。未知の値は「不明」 */
function kindLabel(kind: TaskKind): string {
  return Object.hasOwn(KIND_NAMES, kind) ? KIND_NAMES[kind] : "不明";
}

/** 課題は元のサービスの言葉のまま。PR と MR は、`merged` を「マージ済み」、未知の値を「不明」にする */
function statusLabel(task: Pick<TaskView, "kind" | "status">): string {
  if (task.kind === "issue") return task.status;
  if (task.status === "merged") return "マージ済み";
  return KNOWN_PULL_STATUSES.has(task.status) ? task.status : "不明";
}

const COLUMNS = ["タスク", "種類", "取得元", "サービス", "状態", "担当", "開始日", "期限"] as const;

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

function taskRow(task: TaskView, onOpen: (id: string) => void): HTMLElement {
  const row = el("tr", task.closed ? "closed" : undefined);
  const title = el("td", "title");
  title.append(titleButton(task, onOpen));
  row.append(title);
  cell(row, kindLabel(task.kind), "kind");
  cell(row, task.sourceLabel);
  const service = el("td");
  const mark = el("span", `service-mark ${task.service}`, SERVICE_NAMES[task.service]);
  service.append(mark);
  row.append(service);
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

function ganttChart(
  all: readonly TaskView[],
  onOpen: (id: string) => void,
  showLine: boolean,
): HTMLElement {
  // PR と MR は期限がないので、ガントには課題だけを並べ、件数を案内する(FR-010)
  const tasks = ganttTasks(all);
  const layout = ganttLayout(tasks);
  const line = lightning(todayText(), tasks, layout);
  const chart = el("div", "gantt");
  const requests = requestCount(all);
  if (requests > 0) {
    chart.append(el("p", "gantt-requests", `PR と MR は一覧に出ています(${String(requests)}件)`));
  }
  if (layout.from !== null && layout.to !== null) {
    chart.append(el("div", "gantt-range", `${layout.from} 〜 ${layout.to}`));
  }
  const body = el("div", "gantt-body");
  tasks.forEach((task, index) => {
    const row = el("div", task.closed ? "gantt-row closed" : "gantt-row");
    const title = el("span", "gantt-title");
    title.append(titleButton(task, onOpen));
    row.append(title);
    row.append(el("span", "gantt-source", task.sourceLabel));
    const track = el("span", "gantt-track");
    const place = layout.rows[index];
    if (place !== undefined && place.kind !== "none") {
      const bar = el(
        "span",
        `${place.kind === "bar" ? "gantt-bar" : "gantt-due-only"} ${task.service}`,
      );
      bar.style.left = `${String(place.left)}%`;
      bar.style.width = `${String(place.width)}%`;
      bar.title = `${task.start ?? ""} 〜 ${task.due ?? ""}`;
      track.append(bar);
      const point = line.points[index];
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
  });
  const overlay = el("div", "gantt-overlay");
  if (layout.from !== null) {
    const today = el("div", "gantt-today");
    today.style.left = `${percentText(line.todayPercent)}%`;
    overlay.append(today);
    const coords = line.points.flatMap((point, row) =>
      point.kind === "none" ? [] : [{ x: point.percent, row }],
    );
    if (showLine && coords.length > 0) overlay.append(lightningSvg(coords, tasks.length));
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
          `${source.sourceLabel}: 取りきれていません。全部取り直すを押すと、最後まで取れます`,
        ),
      );
    }
  }
  return lines;
}

/** 画面を root に描く。サービスの印と「案件の全部を見る」は、この中だけで動かし、通信しない(FR-007、FR-019) */
export function mountBoard(root: HTMLElement, handlers: BoardHandlers = {}): Board {
  let current: StateMessage | null = null;
  let currentKey = "";
  let filter: ViewFilter = { services: [], sourceKey: null };
  let mode: "list" | "gantt" = "list";
  // 保存しない。パネルを開き直すと true に戻る(FR-011)
  let showLine = true;

  function render(state: StateMessage): void {
    const sources = visibleSources(state.sources, filter);
    const tasks = applyFilter(state.tasks, filter);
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
        mode === "gantt" ? ganttChart(tasks, onOpen, showLine) : taskTable(tasks, onOpen),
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
      }
      current = state;
      render(current);
    },
  };
}
