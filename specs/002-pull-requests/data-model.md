# Data Model: プルリクエストとマージリクエスト

型の正本は [docs/データ構造.md](../../docs/データ構造.md)。ここには差分と検査だけを書く。

## エンティティの差分

| 名前 | 追加 | 中身 |
| --- | --- | --- |
| `Task` | `kind` | `issue`、`pull_request`、`merge_request`。Backlog はいつも `issue` |
| `Task` | `status` | `merged`、`draft` も使う。画面に出すのは既知の語だけ |
| `RefetchProgress` | `stream` | `issues` か `merge_requests`。GitLab 以外は `issues` |
| `CacheFile` | `version` | 2 |

## 検査(FR との対応)

| 検査 | 要件 |
| --- | --- |
| `kind` が `pull_request` か `merge_request` のとき、`start` と `due` は `null` | FR-007 |
| 状態の写しは、FR-005 の表のとおり。閉じた下書きは `closed` | FR-005 |
| 既知でない状態は、画面で「不明」 | FR-005、FR-012 |
| `closed` は、閉じたものとマージ済みで true | FR-005、FR-009 |
| `stream` は2つの語、`next` のページ番号は 1〜20 の整数。外れたら控えを使わない | FR-006 |
| `version` が 2 でない控えは使わない | FR-011 |
| 同じプルリクエストが2つの取得元から来たら、1つにまとめ、取得元は `updatedAt` が新しい方 | FR-004、FR-013 |

## 状態の動き(GitLab の全部取り直し)

```text
issues(ページ n) -> issues が終わる -> merge_requests(ページ n+1) -> 終わる: complete
                 \-> 上限(20ページ)で止まる: 続きに stream と next を保存
```

- 上限は合計で数える。
- 失敗した回は、保存済みのタスクと続きを前回のまま残す(`refetch-all-tasks/keep-tasks-when-a-refetch-fails`)。
