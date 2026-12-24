# Data Model: 呼び出しの上限の扱い

型の正本は [docs/データ構造.md](../../docs/データ構造.md)。この機能は、控え(`cache.json`、版 4)に項目を足さない。
下の型は、メモリの中だけで持つ。

## 純粋な関数(`src/core/rate-limit.ts`)

| 関数 | 入力 | 結果 |
| --- | --- | --- |
| `classifyRateLimit(service, status, headers, now)` | サービス、状態の番号、小文字の名前のヘッダー辞書、今の時刻 | `{ limited, waitMinutes }`。`limited` は真偽で、FR-002 の表のとおり。`waitMinutes` は `null` か 1〜1,440 の整数 |
| `parseRemaining(service, headers)` | サービス、ヘッダー辞書 | 0 以上の整数か `null`。数でない、負、小数、長い文字列、改行を含むものは `null` |

`waitMinutes` の決め方(FR-005): 待つ秒数があればそれ、なければ戻る時刻と今の差を分に切り上げ、1 未満は 1。
数でない、過去、24時間(1,440 分)より先は `null`。GitLab の 403 の `Retry-After` は見ない。

## 呼び出しの数(`src/adapters/http.ts`)

```ts
type CallKind = "issues" | "reviews" | "comments";

interface CallUsage {
  total: number;
  byKind: Record<CallKind, number>;
  remaining: number | null; // 最後に読めた残り。読めなければ null
}
```

| 項目 | 決まり |
| --- | --- |
| `total` | 実際に出した呼び出し(状態の番号に関わらず、通信の例外も数える。URL の検査で拒否したものは数えない)。`byKind` の合計と同じ |
| `byKind` | 課題(PR と MR を含む)、状態、コメント。GitHub の Projects は、課題と状態が同じ呼び出しなので、課題に数える |
| `remaining` | 読めた返事の値で上書きする。読めなかった返事では、前の値を残す |
| `exhausted` | `remaining === 0` のとき true。取得元の1回の取得の中で、一度立ったら戻さない |

`CallMeter` は、取得元の1回の取得ごとに作り、`FetchOptions` で各アダプターへ渡す。

## 型の差分

| 型 | 足す項目 | 中身 |
| --- | --- | --- |
| `SourceError`(`core/errors.ts`) | `waitMinutes?: number` | 1〜1,440 の整数。伝えないときは付けない。文は「あと n 分ほど待ってからもう一度押してください」。付けないときは今の文 |
| `SourceOutcome`(`extension/refresh.ts`) | `usage: CallUsage` | 行の材料。失敗した取得元でも、数えた分を持つ |
| `SourceStatus.error`(`core/messages.ts`) | `waitMinutes?: number` | Webview に送るだけで、控えには入れない |
| `CommentStatus` | `"rateLimited"` | コメントを読む前か途中で上限になった。画面は「コメントを取りきれていない」 |

## 上限のあとの控え(spec.md User Story 2 の表の実装先)

| 場合 | `fetchedAt` | `commentsSince` | `review` | 実装 |
| --- | --- | --- | --- | --- |
| 課題が残り 0 で止まった(ページが残る) | 進めない | 進めない | 取れたものは読み直さず前回のまま(`keepMissing`) | `applyResult` の `complete: false` の枝。コメントと状態は読まない |
| 課題の最後の呼び出しで残り 0 | 進める | 進めない | 取れた PR と MR は `null` | `complete: true` の枝。`applyComments` の前に `exhausted` を見て、読まずに `rateLimited` |
| コメントで残り 0 | 進める | 読めたところまで | 状態は読まず `null` | `applyComments` が、残り 0 の `rateLimit` を `failed` と区別して `rateLimited` にする |
| コメントで 429、上限の 403 | 進める | 進めない(`commentRefs` も前回のまま) | 状態は読まず `null` | 同上。読めた分は残さず、前回のコメントを使う |
| 状態で 429、上限の 403、残り 0 | 進める | 進める | 読めたものは値、ほかは `null` | `ReviewResult.failed: true`(今の決めのまま) |
| 課題の2ページ目以降で 429 か上限の 403 | 進めない | 進めない | `forgetSourceReviews` で `null`。取れた分は捨てる | 失敗として `SourceOutcome.error`(全部取り直しも同じ) |
| 最初の呼び出しから 429 か上限の 403 | 進めない | 進めない | `forgetSourceReviews` で `null`(今の決めのまま) | 失敗として `SourceOutcome.error` |

## `RateLimitGate`(`src/extension/refresh.ts`)

| 項目 | 決まり |
| --- | --- |
| 型 | `Map<取得元の key, SourceError>`。メモリだけ |
| 登録 | 429、上限の 403、残り 0 のどれかで止まった取得元(残り 0 のときは `waitMinutes` を付けない) |
| 使い方 | 同じ更新の中の、同じ `key` の2回目以降は、通信せずに登録した `SourceError` を結果にする |
| 寿命 | 更新(または全部取り直し)の1回。次の更新では空から始める(FR-007) |
