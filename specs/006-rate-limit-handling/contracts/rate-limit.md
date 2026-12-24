# Contract: 取得の中の上限の扱い

外部に公開する API はない。内側の約束だけを書く。判定の表は [spec.md の FR-002](../spec.md)、ヘッダーの名前は
[docs/外部API.md](../../../docs/外部API.md#呼び出しの上限) が正。

## `requestJson` の約束

| 返事 | 動き |
| --- | --- |
| 状態の番号 < 400 | 中身を返す。残りを読み、`CallMeter` を更新する。残りが 0 なら `exhausted` を立てる |
| 429、または `classifyRateLimit` が上限とした 403 | `SourceFailure`(`kind: "rateLimit"`、`waitMinutes` は 1〜1,440 か付けない)を投げる。`exhausted` も立てる |
| 上限でない 401、403 | 今のまま `auth` |
| ほか | 今のまま |

呼び出しは、返事の種類に関わらず、`CallMeter` に1回と数える。

## アダプターの約束

- ページ送り(`collectPages`)は、`exhausted` が立ったら、そのページの中身を使って止まり、`next` を返す。
- コメントと状態の読み取りは、始める前に `exhausted` を見る。立っていたら呼ばない。
- 課題の最後のページ(`next === null`)で残りが 0 になったときは、課題を取りきれたものとして返す。
- 呼び出しの種類(課題、状態、コメント)は、呼ぶ側が `requestJson` に渡す。

## 出力チャネルの行

形は [spec.md の FR-008](../spec.md)。作り方は `formatUsageLine(label, usage)`(`src/core/usage-line.ts`)。

| 入力 | 出力 |
| --- | --- |
| `label` は取得元の表示名(ホストとパスだけ) | 「{label}: 呼び出し {n} 回(課題 {a}、状態 {b}、コメント {c})」 |
| `usage.remaining` が 0 以上の整数 | 末尾に「、残り {x}」。千の区切りは「,」で、4 桁以上の数に付け、3 桁以下には付けない(例: 4,998) |
| `usage.remaining` が `null` | 「、残り」を付けない |

行を書く前に、既存の関数でトークンの値を `***` に置き換える。行は、更新と全部取り直しの終わりに、取得元ごとに1行。
同じ取得元が複数の案件にあっても、1回の更新では1行。

## Webview へのメッセージ

新しい種類はない。`SourceStatus.error` に `waitMinutes?: number` を足す。画面は、`textContent` で
「あと n 分」を既存のエラー行の文に足す。
