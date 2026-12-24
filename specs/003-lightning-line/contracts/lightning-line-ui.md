# Contract: 課題の画面のイナズマ線

新しい `postMessage` はない。拡張機能と Webview の間の約束は、
[001 の webview-messages.md](../../001-mvp-task-board/contracts/webview-messages.md) のまま変わらない。

## 上の帯

| 部品 | クラス | 動き |
| --- | --- | --- |
| イナズマ線の切り替え | `lightning-toggle` | ボタン。ガントのときだけ出して、押せる。一覧のあいだは出さない。押すと `showLine` を反転して描き直す |

## ガント

| 部品 | クラス | 出る条件 | 中身 |
| --- | --- | --- | --- |
| 今日の縦線 | `gantt-today` | ガントに出るタスクが1件以上で、期間がある(日付が1つ以上ある) | 位置は `todayPercent`。切り替えで消えない |
| 線 | `lightning-line` | `showLine` が true で、点が1つ以上 | SVG の `polyline`。座標は数値だけ |
| 遅れの文字 | `lightning-late` | `showLine` が true で、`late` の行 | `遅れ n 日`(n が 9999 を超えるときは `遅れ 9999 日以上`)。`textContent` で入れる |

## 守ること

- 位置と n は、数値に直して 0〜100、1〜9999 に収めた値だけを属性と文字に使う。`NaN` は出さない(FR-010)。
- HTML 文字列を組み立てない。`innerHTML` を使わない。
- 色だけに頼らず、遅れは文字でも出す(FR-007)。
- 切り替えと描き直しで外部へ取りに行かない(FR-009)。
