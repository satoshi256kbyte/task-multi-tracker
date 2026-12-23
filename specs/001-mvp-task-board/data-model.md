# Data Model: MVP 課題ボード

型の正本は [docs/データ構造.md](../../docs/データ構造.md)。ここには、spec の要件から決まる検査と状態の動きだけを書く。
製品が持つ情報の意味は [product-model/entities/](../../product-model/entities/project.md)。

## エンティティ

| 名前 | 正本 | 備考 |
| --- | --- | --- |
| Project(案件) | docs/データ構造.md の `taskMultiTracker.projects` | 名前、取得元の一覧。利用者が設定に書く(FR-012) |
| Source(取得元) | 同上。キーは `<サービス>:<ホスト>/<パス>` | 案件をまたいで共有する(Q5) |
| Task | docs/データ構造.md の `Task` | 3サービスの共通の形 |
| SourceCache | 同上 | 取得元ごとに1つ。`fetchedAt`、`complete`、`tasks`、`refetch` |
| RefetchProgress | 同上 | 全部取り直しの続き |
| SourceError(実行時のみ) | [research.md](research.md) R-02 | 控えには入れない |

## 検査(FR との対応)

| 対象 | 決まり | 要件 |
| --- | --- | --- |
| 案件の `name` | 1〜100文字、案件どうしで重ならない | FR-012 |
| `sources` | 1つ以上。形の違う URL か `credentials` の重複があれば案件ごと一覧から外し、案件名とキーの名前だけ通知する | FR-014 |
| 取得元の URL | `https://`。例外は 127.0.0.1 と localhost の `http://` | FR-018 |
| `credentials` の使い方 | `urlPrefix` に合う取得元にだけ、その行の環境変数のトークンを送る | FR-020 |
| `Task.url` | `https://` で始まらなければ、Task にしない | FR-009、docs/品質.md |
| `Task.start`、`due` | `YYYY-MM-DD` か `null` | docs/データ構造.md |
| `Task.id` | 取得元ごとに一意。同じ `id` が重なれば `updatedAt` の新しい方 | docs/データ構造.md |
| `SourceCache` | トークン、URL のクエリ、エラーの詳細を持たない | FR-014 |

## 状態の動き(取得元ごとの控え)

```mermaid
stateDiagram-v2
  [*] --> 未取得: 控えに項目がない
  未取得 --> 完了: 更新で取りきれた
  未取得 --> 未完了: 更新で上限に届いた(fetchedAt は null のまま)
  完了 --> 完了: 更新で取りきれた(fetchedAt を進める)
  完了 --> 未完了: 更新で上限に届いた(fetchedAt はそのまま)
  完了 --> 取り直し中: 全部取り直しで上限に届いた(refetch を保存)
  取り直し中 --> 取り直し中: 更新(refetch は変えない)/ 全部取り直しでまた上限
  取り直し中 --> 完了: 全部取り直しが最後まで届いた(seenIds にない id を外す)
  未完了 --> 完了: 更新で取りきれた
```

| 結果 | `fetchedAt` | `complete` | `tasks` | `refetch` |
| --- | --- | --- | --- | --- |
| 更新: 取りきれた | 取得を始めた時刻 | true | 差分を統合 | 変えない |
| 更新: 上限に届いた | 進めない | false | 取れた分を統合 | 変えない |
| 更新: 失敗 | 変えない | 変えない | 変えない | 変えない |
| 全部取り直し: 取りきれた | 取得を始めた時刻 | true | `seenIds` と取れた分だけ | null |
| 全部取り直し: 上限に届いた | 変えない | false | 取れた分を上書き | `next` と `seenIds` を更新 |
| 全部取り直し: 失敗 | 変えない | 変えない | 変えない | 変えない |

`fetchedAt` が一度もない取得元は、更新でも全件を取る。画面の「最終更新」は、見せている範囲の取得元の `fetchedAt` の
最も古いもの。`null` の取得元が1つでもあれば、まだ更新していないとして扱う(FR-003)。
