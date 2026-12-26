# Contract: バーンダウンチャートの内側の約束

外部に公開する API はない。拡張機能と Webview の間と、計算と描画の間の約束だけを書く。型は [data-model.md](../data-model.md)、
画面の決まりは [docs/画面構成.md](../../../docs/画面構成.md) が正。

## 拡張機能 → Webview

新しいメッセージの種類はない。`StateMessage.tasks` の `TaskView` が `closedAt: string | null` を持つ(`Task` から継ぐ)。
`url`、元の担当の表記、`refs`、`commentRefs` を送らない決まりは変えない(001 FR-009)。点の配列は送らない(Design Feedback の2行目)。

## Webview → 拡張機能

なし。見せ方の切り替えとサービスの印は、メッセージを送らない(FR-008)。

## 計算と描画の約束

| 場面 | 決まり |
| --- | --- |
| 呼ぶ側 | `render()` が、見せ方が「バーンダウン」のときだけ、`applyFilter` を通した課題で `computeBurndown(visible, today)` を呼ぶ。今日は Webview を動かす PC の地域の日付 |
| 結果が `none` | チャートを描かず、理由を1行の文で出す。`noIssues`: 「課題がありません」、`noDue`: 「期限のある課題がないため、期間が決まりません」、`tooLong`: 「期間が3,660日を超えるため、チャートを出しません」 |
| 結果が `chart` | 横軸は日付、縦軸は件数(0 から `total`)。実線は `remaining` が数のところだけ結ぶ。理想の線は破線 |
| 凡例 | 文字で「実際の残り」「理想」。線の見た目(実線、破線)も変える。色だけで区別しない(FR-010) |
| 読み上げ | SVG に `role="img"` を付け、期間、総件数、今日の残り(実線がないときは理想の線だけ)を1文の `aria-label` で渡す。文は `computeBurndown` の結果から作り、外から来る文字は入れない |
| 注記 | `assumed` が 1 以上のとき、「完了日が取れないため、最後に更新された日に完了したとみなした課題: n件」。0 のときは出さない |
| 文字 | 日付、件数、理由、注記は `textContent` で入れる。SVG の属性に入れるのは、計算した数値だけ(FR-011) |
| 切り替え | 見せ方のボタンに `view-burndown`(ラベルは「バーンダウン」)を足す。選ぶと、一覧の札の操作とガントのイナズマ線の操作は出さない |
| サービスの印 | 外すと、見えている課題で `render()` が呼び直され、数え直される。通信は 0 回(SC-005) |
| 点の数 | 3,660 以下(`computeBurndown` が保証する) |

## 取得アダプターの約束

| サービス | `closedAt` の取り方 |
| --- | --- |
| Backlog(API、CSV) | いつも `null`(応答に項目がない) |
| GitHub(リポジトリの URL) | 課題で `closed` が true のとき `closed_at` |
| GitHub(Projects) | 課題で `closed` が true のとき GraphQL の `closedAt`(問い合わせの項目に足す) |
| GitLab | 課題で `closed` が true のとき `closed_at` |
| PR、MR | いつも `null` |

どのサービスも、`normalizeTask` で `toDate` を通す。追加の呼び出しはしない(FR-006)。
