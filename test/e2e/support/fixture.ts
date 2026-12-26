// 控え(cache.json)の用意。拡張機能が起動して読む前に、保存先へ書く。
// 案件A は3サービスの取得済み、案件B は一度も更新していない(控えに項目がない)、案件C は取得元がない。
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { CacheFile, Service, SourceCache, Task } from "../../../src/core/types";

const STORAGE = path.resolve(
  "test-resources",
  "settings",
  "User",
  "globalStorage",
  "task-multi-tracker.task-multi-tracker",
);

function task(id: string, service: Service, title: string, over: Partial<Task> = {}): Task {
  return {
    id,
    kind: "issue",
    service,
    title,
    status: "未対応",
    closed: false,
    assignee: null,
    start: null,
    due: null,
    url: `https://example.com/${id}`,
    closedAt: null,
    updatedAt: "2026-12-01T00:00:00Z",
    refs: [],
    commentRefs: [],
    review: null,
    ...over,
  };
}

/** 実行日から n 日ずらした日(PC の年月日。YYYY-MM-DD)。イナズマ線の E2E は、期限を実行日からの相対で作る */
export function daysFromToday(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  const two = (v: number): string => String(v).padStart(2, "0");
  return `${String(d.getFullYear())}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** 更新の E2E の控えの時刻。画面では「2026/12/1」と出る */
export const OLD_FETCH = "2026-12-01T12:00:00Z";

function cached(fetchedAt: string, tasks: Task[]): SourceCache {
  return { fetchedAt, complete: true, tasks, commentsSince: null, refetch: null };
}

/** 版 1 の控え。`kind` がなく、版が 1。使われずに、案件が「まだ一度も更新していない」状態になる(FR-011) */
export const LEGACY_CACHE = {
  version: 1,
  sources: {
    "backlog:127.0.0.1:18080/projects/PROJ_B": {
      fetchedAt: "2026-12-01T12:00:00Z",
      complete: true,
      tasks: [
        {
          id: "backlog:127.0.0.1:18080/PROJ_B-1",
          service: "backlog",
          title: "B 版 1 の課題",
          status: "未対応",
          closed: false,
          assignee: null,
          start: null,
          due: null,
          url: "https://example.com/b1",
          updatedAt: "2026-12-01T00:00:00Z",
        },
      ],
      commentsSince: null,
      refetch: null,
    },
  },
};

export const FIXTURE_CACHE: CacheFile = {
  version: 5,
  sources: {
    "backlog:127.0.0.1:18080/projects/PROJ_A": {
      fetchedAt: "2026-12-03T00:00:00Z",
      complete: true,
      tasks: [
        task("backlog-1", "backlog", "Backlog 課題", {
          due: "2026-12-20",
          assignee: "Taro Yamada",
        }),
      ],
      commentsSince: null,
      refetch: null,
    },
    "github:127.0.0.1:18081/org/front": {
      fetchedAt: "2026-12-01T00:00:00Z",
      complete: true,
      tasks: [
        task("github-front-1", "github", "GitHub front 課題", {
          due: "2026-12-10",
          assignee: "taro-yamada",
        }),
        task("github-front-2", "github", "GitHub front 完了", { closed: true, due: "2026-12-05" }),
      ],
      commentsSince: null,
      refetch: null,
    },
    "github:127.0.0.1:18081/org/api": {
      fetchedAt: "2026-12-02T00:00:00Z",
      complete: true,
      tasks: [task("github-api-1", "github", "GitHub api 課題", { assignee: "Hanako_S" })],
      commentsSince: null,
      refetch: null,
    },
    "gitlab:127.0.0.1:18082/group/project": {
      fetchedAt: "2026-12-02T00:00:00Z",
      complete: true,
      tasks: [
        task("gitlab-1", "gitlab", "GitLab 課題", { due: "2026-12-15", assignee: "tyamada01" }),
      ],
      commentsSince: null,
      refetch: null,
    },
    // 更新の E2E 用。案件D〜G は、それぞれ別の取得元を持ち、案件A・B と控えを共有しない
    "github:127.0.0.1:18081/org/d-repo": cached(OLD_FETCH, [
      task("github:127.0.0.1:18081/org/d-repo#1", "github", "D 古い題名"),
      task("github:127.0.0.1:18081/org/d-repo#2", "github", "D 変わらない", {
        assignee: "Sato_Ichiro",
      }),
    ]),
    "gitlab:127.0.0.1:18082/group/d-project": cached(OLD_FETCH, [
      task("gitlab:127.0.0.1:18082/group/d-project#5", "gitlab", "D GitLab 課題", {
        assignee: "sato ichiro",
      }),
    ]),
    "backlog:127.0.0.1:18080/projects/PROJ_E": cached(OLD_FETCH, [
      task("backlog:127.0.0.1:18080/PROJ_E-1", "backlog", "E Backlog 前回の課題", {
        assignee: "--",
      }),
    ]),
    "github:127.0.0.1:18081/org/e-repo": cached(OLD_FETCH, [
      task("github:127.0.0.1:18081/org/e-repo#1", "github", "E 古い題名", {
        assignee: "$(rocket) Ghost",
      }),
    ]),
    "github:127.0.0.1:18081/org/f-repo": cached(OLD_FETCH, [
      task("github:127.0.0.1:18081/org/f-repo#99", "github", "F 前回の課題"),
    ]),
    "gitlab:127.0.0.1:18082/group/f-limit": cached(OLD_FETCH, [
      task("gitlab:127.0.0.1:18082/group/f-limit#7", "gitlab", "F GitLab 前回の課題"),
    ]),
    // 残り 0 で止まる E2E 用。案件V と案件W は同じ取得元を使う。案件X は 429 を繰り返し押す
    "github:127.0.0.1:18081/org/v-repo": cached(OLD_FETCH, [
      task("github:127.0.0.1:18081/org/v-repo#99", "github", "V 前回の課題"),
    ]),
    "github:127.0.0.1:18081/org/x-repo": cached(OLD_FETCH, [
      task("github:127.0.0.1:18081/org/x-repo#99", "github", "X 前回の課題"),
    ]),
    "github:127.0.0.1:18081/org/g-repo": cached(OLD_FETCH, [
      task("github:127.0.0.1:18081/org/g-repo#1", "github", "G 前回の課題"),
    ]),
    // 全部取り直しの E2E 用。案件H〜J
    "github:127.0.0.1:18081/org/h-repo": cached(OLD_FETCH, [
      task("github:127.0.0.1:18081/org/h-repo#1", "github", "H 古い題名 1"),
      // 完了日を持つ課題。取り直しの応答では再び開かれているので、完了日は消える
      task("github:127.0.0.1:18081/org/h-repo#2", "github", "H 古い題名 2", {
        closed: true,
        status: "closed",
        closedAt: daysFromToday(-4),
      }),
      task("github:127.0.0.1:18081/org/h-repo#3", "github", "H 元で消えた課題"),
    ]),
    "github:127.0.0.1:18081/org/i-ok": cached(OLD_FETCH, [
      task("github:127.0.0.1:18081/org/i-ok#1", "github", "I 古い題名"),
      task("github:127.0.0.1:18081/org/i-ok#2", "github", "I 元で消えた課題"),
      task("github:127.0.0.1:18081/org/i-ok#3", "github", "I 古い PR", {
        kind: "pull_request",
        status: "open",
      }),
    ]),
    "gitlab:127.0.0.1:18082/group/i-fail": cached(OLD_FETCH, [
      task("gitlab:127.0.0.1:18082/group/i-fail#4", "gitlab", "I 失敗した取得元の課題"),
      task("gitlab:127.0.0.1:18082/group/i-fail!5", "gitlab", "I 失敗した取得元の MR", {
        kind: "merge_request",
        status: "opened",
      }),
    ]),
    "github:127.0.0.1:18081/org/j-repo": cached(OLD_FETCH, [
      task("github:127.0.0.1:18081/org/j-repo#1", "github", "J 古い題名"),
      task("github:127.0.0.1:18081/org/j-repo#99", "github", "J 元で消えた課題"),
    ]),
    // 全部取り直しの PR と MR の E2E 用。案件I は PR と MR、案件P は MR が元で消える、案件N は課題のあとの MR の続き
    "gitlab:127.0.0.1:18082/group/p-lab": cached(OLD_FETCH, [
      task("gitlab:127.0.0.1:18082/group/p-lab#1", "gitlab", "P 古い課題"),
      task("gitlab:127.0.0.1:18082/group/p-lab!2", "gitlab", "P 古い MR", {
        kind: "merge_request",
        status: "opened",
      }),
      task("gitlab:127.0.0.1:18082/group/p-lab!3", "gitlab", "P 元で消えた MR", {
        kind: "merge_request",
        status: "opened",
      }),
    ]),
    "gitlab:127.0.0.1:18082/group/n-lab": cached(OLD_FETCH, [
      task("gitlab:127.0.0.1:18082/group/n-lab!99", "gitlab", "N 元で消えた MR", {
        kind: "merge_request",
        status: "opened",
      }),
    ]),
    // 元のサービスで開く E2E 用。案件K。url は取得元と同じホストとポートの https://
    "github:127.0.0.1:18081/org/k-repo": cached(OLD_FETCH, [
      task("github:127.0.0.1:18081/org/k-repo#1", "github", "K 開く課題", {
        url: "https://127.0.0.1:18081/org/k-repo/issues/1",
        assignee: "TARO.YAMADA",
      }),
      task("github:127.0.0.1:18081/org/k-repo#2", "github", "K 開く PR", {
        kind: "pull_request",
        status: "open",
        url: "https://127.0.0.1:18081/org/k-repo/pull/2",
        assignee: "TARO.YAMADA",
      }),
    ]),
    // PR/MR の状態の E2E 用。案件T は更新のたびに状態が変わる PR を1つ持つ。S と U は更新で取る
    "github:127.0.0.1:18081/org/t-repo": cached(OLD_FETCH, [
      task("github:127.0.0.1:18081/org/t-repo#1", "github", "T PR", {
        kind: "pull_request",
        status: "open",
        review: { approval: "none", ci: "running", conflict: false },
      }),
    ]),
    // イナズマ線の E2E 用。案件L は遅れが2件、案件M は完了と期限が今日以降だけ。期限は実行日からの相対
    "github:127.0.0.1:18081/org/l-repo": cached(OLD_FETCH, [
      task("github:127.0.0.1:18081/org/l-repo#1", "github", "L 遅れ10日", {
        due: daysFromToday(-10),
      }),
      task("github:127.0.0.1:18081/org/l-repo#2", "github", "L 遅れ3日", {
        due: daysFromToday(-3),
      }),
      task("github:127.0.0.1:18081/org/l-repo#3", "github", "L 期限内", { due: daysFromToday(5) }),
      task("github:127.0.0.1:18081/org/l-repo#4", "github", "L 完了", {
        closed: true,
        due: daysFromToday(-7),
      }),
    ]),
    "github:127.0.0.1:18081/org/m-repo": cached(OLD_FETCH, [
      task("github:127.0.0.1:18081/org/m-repo#1", "github", "M 今日", { due: daysFromToday(0) }),
      task("github:127.0.0.1:18081/org/m-repo#2", "github", "M 期限内", { due: daysFromToday(4) }),
      task("github:127.0.0.1:18081/org/m-repo#3", "github", "M 完了", {
        closed: true,
        due: daysFromToday(-6),
      }),
    ]),
    // CSV の取得元の E2E 用。案件CSV は前回の課題を1つ持ち、CSV にないので更新で外れる。案件CSV2 は全部取り直しで外れる
    "backlog:127.0.0.1:18080/projects/DEMO": cached(OLD_FETCH, [
      task("backlog:127.0.0.1:18080/DEMO-99", "backlog", "CSV 前回の課題"),
    ]),
    "backlog:127.0.0.1:18080/projects/MARK": cached(OLD_FETCH, [
      task("backlog:127.0.0.1:18080/MARK-99", "backlog", "CSV2 前回の課題"),
    ]),
    // US3 の E2E 用。読めない CSV の取得元は、前回の課題を持つ。更新しても、前回のまま残る
    ...Object.fromEntries(
      ["MISS", "SHAPE", "BIG", "ROWS", "ELSE", "PIPE", "SKIP", "DUP", "EMPTY", "TENK", "MIXC"].map(
        (key) => [
          `backlog:127.0.0.1:18080/projects/${key}`,
          cached(OLD_FETCH, [
            task(`backlog:127.0.0.1:18080/${key}-99`, "backlog", `前回の課題 ${key}`),
          ]),
        ],
      ),
    ),
    "github:127.0.0.1:18081/org/mix-repo": cached(OLD_FETCH, [
      task("github:127.0.0.1:18081/org/mix-repo#1", "github", "前回の課題 MIXG"),
    ]),
    // バーンダウンチャートの E2E 用。案件BD は課題4件(開始日つき、完了日あり、完了日なし、期間なし)と PR と MR。日付は実行日からの相対
    "github:127.0.0.1:18081/org/bd-repo": cached(OLD_FETCH, [
      task("github:127.0.0.1:18081/org/bd-repo#1", "github", "BD 開始と期限", {
        start: daysFromToday(-9),
        due: daysFromToday(10),
      }),
      task("github:127.0.0.1:18081/org/bd-repo#2", "github", "BD 完了日あり", {
        closed: true,
        status: "closed",
        due: daysFromToday(-5),
        closedAt: daysFromToday(-5),
      }),
      task("github:127.0.0.1:18081/org/bd-repo#3", "github", "BD 完了日なし", {
        closed: true,
        status: "closed",
        updatedAt: `${daysFromToday(-3)}T12:00:00Z`,
      }),
      task("github:127.0.0.1:18081/org/bd-repo#4", "github", "BD 期間なし"),
      task("github:127.0.0.1:18081/org/bd-repo#5", "github", "BD PR", {
        kind: "pull_request",
        status: "open",
        due: null,
      }),
      task("github:127.0.0.1:18081/org/bd-repo#6", "github", "BD 閉じた PR", {
        kind: "pull_request",
        status: "merged",
        closed: true,
      }),
    ]),
  },
};

/** 案件A の課題の題名。決まった並び順(未完了が先、期限が近い順、期限なしは最後、完了は後ろ) */
export const PROJECT_A_TITLES = [
  "GitHub front 課題",
  "GitLab 課題",
  "Backlog 課題",
  "GitHub api 課題",
  "GitHub front 完了",
];

let seeded = false;

/** 最初の1回だけ書く。拡張機能は、案件の一覧を開いたときに起動して、これを読む */
export async function seedCache(): Promise<void> {
  if (seeded) return;
  await mkdir(STORAGE, { recursive: true });
  // 版 1 の控えで起動する回(run.mjs の legacy)だけ、版 1 の控えを置く
  const legacy = process.env["TMT_E2E_LEGACY_CACHE"] === "1";
  await writeFile(
    path.join(STORAGE, "cache.json"),
    JSON.stringify(legacy ? LEGACY_CACHE : FIXTURE_CACHE),
  );
  seeded = true;
}

/** 保存した控えを読み直す。画面を操作しても課題が減っていないことを見る */
export async function readCache(): Promise<CacheFile> {
  return JSON.parse(await readFile(path.join(STORAGE, "cache.json"), "utf8")) as CacheFile;
}

/** 案件A の取得元の課題の数 */
export function projectATaskCount(cache: CacheFile): number {
  return Object.entries(cache.sources)
    .filter(([key]) => /PROJ_A$|org\/front$|org\/api$|group\/project$/.test(key))
    .reduce((sum, [, source]) => sum + source.tasks.length, 0);
}
