# Contract: 課題の画面の枝

`postMessage` の種類は増えない。`state` に項目を足す
([docs/画面構成.md](../../../docs/画面構成.md#webview-とのやり取り)。Design Feedback の4行目)。

## state の差分

| 項目 | 中身 |
| --- | --- |
| `links` | `{ issueId, branchId, strength }` の配列。絞る前の全部 |
| `sources[].comments` | `partial`、`failed`、なし |

## ガント

| 部品 | クラス | 出る条件 | 中身 |
| --- | --- | --- | --- |
| 枝の行 | `gantt-branch` | 課題の行のすぐ下。つながった完了していない(`closed` が false)PR と MR で、課題とその PR のサービスが見えている | 字下げ。左にサービスと種類のアイコン(読み上げの名前付き)と題名。札は 005 が題名の右に足す(ここでは出さない)。右は棒なし。`id` の昇順 |
| 言及の文字 | `branch-comment-note` | 強さが `comment` の枝 | 「コメントで言及」。`textContent` で入れる |
| 件数の案内 | `branch-unlinked-note` | 枝にならない PR と MR が1件以上(FR-015) | 「ほかの PR と MR は一覧に出ています(n件)」。ガントの上 |
| コメントの案内 | `comment-status-note` | `comments` が `partial` か `failed` の取得元ごとに1行。エラーの欄とは別 | 「コメントを途中まで読みました。もう一度更新を押すと続きから読みます」(`partial`)。`failed` は、取りきれていないことと、もう一度更新を押すと続きから読むこと |

## 守ること

- 枝の行は、棒の要素(`gantt-bar` など)を持たない。左に種類のアイコン(`git-pull-request`)があり、サービスと種類の名前を `title` と `aria-label` に持つ(SC-001)。
- 枝の行は、イナズマ線の点を持たない。縦の位置は、枝の行も数えた行の位置で測る(003)。
- 外から来る文字(題名、状態、取得元の名前)は `textContent` だけで入れる。`innerHTML` を使わない(FR-016)。
- 題名を選んだときは、`openTask` に `id` だけを送る。001、002 と同じ。
- 切り替えと描き直しで外部へ取りに行かない(FR-017)。
