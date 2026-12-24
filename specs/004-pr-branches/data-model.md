# Data Model: 課題の下の枝

型の正本は [docs/データ構造.md](../../docs/データ構造.md)。ここには差分と検査だけを書く。

## エンティティの差分

| 名前 | 追加 | 中身 |
| --- | --- | --- |
| `Task` | `refs` | 題名、本文(GitLab のマージリクエストはブランチ名も)にある参照。50件まで |
| `Task` | `commentRefs` | コメントにある参照。50件まで |
| `SourceCache` | `commentsSince` | コメントを読んだところまで。まだなら `null` |
| `CacheFile` | `version` | 3 |

### 画面へ送るもの(保存しない)

| 名前 | 中身 |
| --- | --- |
| `Link` | `{ issueId, branchId, strength }`。`strength` は `body` か `comment` |
| `StateMessage.links` | `Link[]`。絞る前の全部 |
| `SourceStatus.comments` | `"partial"`(上限に届いた)、`"failed"`(取得に失敗)、なし |

`refs` と `commentRefs` は `TaskView` に入れない。

## 検査(FR との対応)

| 検査 | 要件 |
| --- | --- |
| `extractRefs` の結果は、タスクの `id` の形か `backlog-key:` の形だけで、50件以内、重複なし、自分を含まない | FR-001、FR-002 |
| 10,000文字を超える文は、先頭の10,000文字だけで結果が決まる | FR-001 |
| コメントの参照の統合は、先に出た順で重複を除き、先頭の50件 | FR-003 |
| 何回に分けて読んでも、1回で読んだときと `commentRefs` が同じ | FR-003、FR-005、SC-004 |
| 全部取り直しの1回目は、成功したときだけ `commentsSince` を `null`、`commentRefs` を空に戻して読み直す | FR-005 |
| 控えを読むとき、`refs`、`commentRefs` の要素が参照の形でない、`commentsSince` が文字列でも `null` でもない控えは使わない | FR-009 |
| 版が 3 でない控えは使わない | FR-009 |
| 課題どうし、プルリクエストどうしの参照ではつながない | FR-010 |
| `backlog-key:` は、`id` が `/{課題キー}` で終わる Backlog の課題が1つだけのときだけ当てる | FR-010 |
| 強さは、`refs` にあれば `body`、`commentRefs` にしかなければ `comment` | FR-011 |
| 枝に出る数は、つながった課題の数(隠れていないもの)と同じ | FR-013、SC-002 |

## 状態の動き(コメントの続き)

```text
更新:        課題を取る -> 成功 -> コメントを commentsSince から読む -> 参照を足す -> 位置を進める
                                  \-> 上限(20ページ): そこまでを使い、位置をそこまでにする(partial)
                                  \-> 失敗: 位置も参照も前のまま(failed)。課題は取れた分で新しくする
全部取り直し: 1回目 -> コメントを最初から読む -> 成功したら、参照を置き換える。失敗したら前のまま
              2回目以降 -> 続きから読んで足す
```
