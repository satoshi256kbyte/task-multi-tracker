# Data Model: イナズマ線

保存する項目はない。控え([docs/データ構造.md](../../docs/データ構造.md))と `TaskView`
([contracts/webview-messages.md](../../specs/001-mvp-task-board/contracts/webview-messages.md))は変えない。

## 入力

| 名前 | 中身 |
| --- | --- |
| `today` | PC の日付。`YYYY-MM-DD`。呼び出し側が渡す |
| `tasks` | ガントに出る `TaskView`(`closed`、`start`、`due` を使う)。行の順 |
| `layout` | `ganttLayout(tasks)` の結果(`from`、`to`)。期間は変えない |

## 出力: `LightningLine`

| 項目 | 型 | 中身 |
| --- | --- | --- |
| `todayPercent` | 数値 0〜100 | 今日の縦線の位置。期間の外なら 0 か 100 |
| `points` | 配列(入力と同じ順、同じ数) | 行ごとの点。下の表 |

`points` の1要素:

| 項目 | 型 | 中身 |
| --- | --- | --- |
| `kind` | `"none"`、`"on-time"`、`"late"` | `none` は期限なしか不正な日付で、線から外す |
| `percent` | 数値 0〜100 | `on-time` は `todayPercent` と同じ。`late` は期限の日の位置を 0〜100 に収めた値 |
| `lateDays` | 整数 1 以上 | `late` だけ。期限の日から実際の今日までの日数。表示は 9999 で止める |

期間がない(`from` が null)ときは、`points` を空にして線を描かない(FR-011)。

## 決まり

| 条件 | 結果 | 要件 |
| --- | --- | --- |
| `closed` が true | `on-time` | FR-003 |
| `closed` が false で、期限が今日以降 | `on-time` | FR-003 |
| `closed` が false で、期限が今日より前 | `late`。`lateDays` は期限から今日まで | FR-004、FR-007 |
| 期限なし、または不正な日付 | `none` | FR-005、FR-010 |
| 今日が期間の外 | `todayPercent` は 0 か 100 | FR-006 |
| 期限が期間の始まりより前 | `percent` は 0 | Q5 |

`none` の行は点を持たない。折れ線は、前後の点をそのまま結ぶ。

プルリクエストとマージリクエストは、そもそも `tasks` に入らない(ガントに出ないため。FR-005)。

## 状態

切り替えは、`mountBoard` の中の真偽値 `showLine`(初期値 true)。一覧のあいだも値は残る(FR-011)。
パネルを開き直すと、Webview が作り直されて true に戻る(FR-009)。
