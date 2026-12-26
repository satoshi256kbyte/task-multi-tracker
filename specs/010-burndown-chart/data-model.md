# Data Model: バーンダウンチャート

型の正本は [docs/データ構造.md](../../docs/データ構造.md)。この機能が保存に足すのは、`Task.closedAt` と、控えの版 5 だけ。
下の「バーンダウン」の型は、メモリの中だけで持つ(FR-004、SC-006)。

## 保存するもの

| 型 | 足す項目 | 中身 |
| --- | --- | --- |
| `Task` | `closedAt: string \| null` | 完了した日(`YYYY-MM-DD`)。完了していない、再び開かれた、取れない、PR と MR のときは `null` |
| `CacheFile` | `version: 5` | 版 4 以前の控えは使わず、空から始める(通知の文は既存の `CACHE_SHAPE_CHANGED`) |

読むときの検査(`src/storage/cache.ts`): `closedAt` は、文字列で、`toDate` を通って同じ値になるものだけ。それ以外(欠け、型違い、存在しない日付)は `null`。
控え全体は捨てない。`kind` が課題でないタスクと、`closed` が false のタスクの `closedAt` は `null` に直す。

## 取得(`src/core/normalize.ts`)

| 関数 | 入力 | 結果 |
| --- | --- | --- |
| `normalizeTask(raw)` | `RawTask`(`closedAt: string \| null \| undefined` を足す) | `closed` が true の課題だけ `toDate(raw.closedAt)`。ほかは `null`。有効でない値も `null` |

再び開かれた課題は、新しい応答に `closed` が false で入るので、`closedAt` は `null` になる。控えの統合(`merge`)は、新しい方のタスクをそのまま使うので、変更はいらない。

## 純粋な関数(`src/core/burndown.ts`)

```ts
interface BurndownInput {
  kind: TaskKind;
  closed: boolean;
  start: string | null;
  due: string | null;
  closedAt: string | null;
  updatedAt: string;
}

interface BurndownPoint {
  date: string;              // YYYY-MM-DD
  remaining: number | null;  // その日の終わりの残り。今日より後は null(実線を引かない)
  ideal: number;             // 理想の線の値
}

type BurndownNone = "noIssues" | "noDue" | "tooLong";

type BurndownResult =
  | { kind: "chart"; points: BurndownPoint[]; total: number; assumed: number }
  | { kind: "none"; reason: BurndownNone };

function computeBurndown(tasks: readonly BurndownInput[], today: string): BurndownResult;
```

| 項目 | 決まり |
| --- | --- |
| 数える課題 | `kind` が `issue` のものだけ。サービスの印で隠した課題は、呼ぶ側が入れない(FR-004、FR-008) |
| `none` | 課題が0件は `noIssues`。期限のある課題が0件は `noDue`。期間が3,660日を超えるときは `tooLong`(点を作らない)。順にこの順で判定する |
| 期間 | 始まりは最も早い `start`(1件もなければ最も早い `due`)。終わりは最も遅い `due`。始まりが終わりより後なら、始まりを終わりに合わせる(research R-05) |
| 日数 | 始まりから終わりまで、両端を含む。3,660日以下 |
| 完了日 | `closedAt`。`closed` が true で `closedAt` が `null` なら `updatedAt` の日付の部分(みなし)。`closed` が false は、完了日なし |
| `total` | 数える課題の全数 |
| `assumed` | みなした課題の件数 |
| `remaining` | 日 d で、`total` から「完了日が d 以下の課題の数」を引いた数。今日より後の日は `null`。期間の最初の日が今日より後なら、すべて `null` |
| `ideal` | 最初の日の残りを r0、日数を n として、`n >= 2` なら `r0 * (n - 1 - i) / (n - 1)`(i は 0 始まりの日の番号)。`n == 1` なら 0 |

性質(プロパティテストで確かめる。[docs/品質.md](../../docs/品質.md)):

- `0 <= remaining <= total`
- 再び開かれた課題がない入力では、`remaining` は日が進んでも増えない(再び開かれた課題は、新しい応答で `closedAt` が `null` になった課題そのものなので、1つの入力の中では区別できない。この性質は、完了日をそのまま使う入力で確かめる)
- `n >= 2` のとき、最初の日の `ideal` はその日の `remaining`(最初の日が今日以前のとき)、最後の日の `ideal` は 0
- `kind` が `issue` でないタスクを足しても、結果は同じ
- 入力の順番を入れ替えても、結果は同じ
- 点の数は 3,660 以下

## 状態遷移

なし。画面の見せ方(`"list" | "gantt" | "burndown"`)は、Webview のメモリだけで持ち、保存しない。
パネルを開き直したときの見せ方は、この機能では変えない。いまのコードの最初の見せ方は一覧で、docs/画面構成.md と spec の User Story 2 は
「ガントに戻る」と書いている。食い違いは、この機能の外にある。人に聞く(plan の質問)。
