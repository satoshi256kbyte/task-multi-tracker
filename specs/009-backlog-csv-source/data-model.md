# Data Model: Backlog の CSV の取得元

型の正本は [docs/データ構造.md](../../docs/データ構造.md)。この機能は、控え(`cache.json`、版 4)に項目を足さない。
下の型は、メモリの中だけで持つ。

## 設定(`src/config/settings.ts`)

| 型 | 項目 | 中身 |
| --- | --- | --- |
| `ResolvedSource` | `csv?: string` | 読むファイルの絶対パス。設定の `csv` を R-04 のとおりに解決したもの。なければ API の取得元 |

`csv` は、通知、ログ、控え、画面に出さない(FR-012)。`label` と `key` は URL から作る既存のとおり。

## 純粋な関数(`src/core/backlog-csv.ts`)

| 関数 | 入力 | 結果 |
| --- | --- | --- |
| `decodeCsv(bytes)` | ファイルのバイト列 | 文字列。UTF-8 で読めなければ Shift_JIS。BOM は外す |
| `parseBacklogCsv(text, source)` | 文字列、`host` とプロジェクトキー | `{ tasks, skipped }`、または形の違い(`"shape"`) |
| `rowToTask(row, source)` | 1行(列名で引く)、取得元 | `Task` か、飛ばす理由の種類(値は持たない) |

`parseBacklogCsv` の結果の決め方:

| 状態 | 結果 |
| --- | --- |
| 1行目に必要な列が足りない | 形の違い |
| データ行が0件 | `tasks: []`、`skipped: 0` |
| データ行が1件以上で、使う行が0件 | 形の違い |
| それ以外 | 使う行(重複は `更新日` が新しい方)の `tasks` と、検査で飛ばした行の数 `skipped` |

`rowToTask` の `Task`:

| 項目 | 値 |
| --- | --- |
| `kind`、`service` | `issue`、`backlog` |
| `refs` | `extractRefs(件名 + 詳細)`。先頭 10,000 文字まで、50件まで |
| `commentRefs` | `コメント1`〜`コメント200` のそれぞれに `extractRefs`。合わせて50件まで。201列目以降は読まない |
| `review` | `null` |

そのほかは [docs/外部API.md](../../docs/外部API.md#backlog-の-csv) の表のとおり。

## 読み込み(`src/adapters/backlog-csv.ts`)

```ts
fetchBacklogCsv(source: ResolvedSource): Promise<FetchResult & { skipped: number; fileCount: number }>
```

- 成功: `complete: true`、`next: null`、`fetchedAt` に使う更新時刻(ISO 8601)を別に返す
- 失敗: `SourceFailure`(`csvUnreadable` か `csvShape`)を投げる。メッセージにパスと値を入れない
- `fileCount` は「CSV を読みました(n 件)」の n。使った課題の数

## 控えへの反映

| 結果 | 控え |
| --- | --- |
| 読めた | その取得元の `tasks` を、読んだ課題だけに置き換える(001 の `applyResult` と同じ。`complete: true`)。`fetchedAt` は更新時刻、`commentsSince` と `refetch` は `null` |
| 失敗 | 前回のまま。PR/MR の札は「不明」にしない(通信の失敗ではなく、札を作る元がないだけなので、前の値を残す) |

## エラーの種類(`src/core/errors.ts`)

| 種類 | 文(取得元の名前と数だけ) |
| --- | --- |
| `csvUnreadable` | 「{名前}: CSV を読めません」 |
| `csvShape` | 「{名前}: CSV の形が違います」 |
| 飛ばした行あり | 「{名前}: CSV の {n} 行を読めず、飛ばしました」 |
