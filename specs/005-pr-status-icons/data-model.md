# Data Model: サービス・種類のアイコンと PR/MR の状態の札

型の正本は [docs/データ構造.md](../../docs/データ構造.md)。保存するのは `Task.review` だけで、札、絞り込み、並びは保存しない。

## 控え(版 4)

| 項目 | 中身 | 検査 |
| --- | --- | --- |
| `Task.review` | `PullRequestState` か `null` | 3項目(`approval`、`ci`、`conflict`)が決まった値の一つ。外れたら、そのタスクだけ `null`(FR-015) |
| `version` | 4 | 違ったら控えを使わず、空から始める |

`review` の持ち方:

| タスク | `review` |
| --- | --- |
| 課題、完了した PR/MR | `null`(札なし) |
| 開いている PR/MR で読めた | 値あり |
| 開いている PR/MR で読めなかった(失敗、上限、一度も読めていない) | `null`(札は「不明」) |

状態の写しの規則(GitHub と GitLab で同じ結果になる)は [docs/外部API.md](../../docs/外部API.md#開いているプルリクエストとマージリクエストの状態承認ci競合) が正で、
ここに重ねて書かない。

## 札(`core/tags.ts`)

```ts
type Tag = "draft" | "approved" | "changes_requested" | "unapproved" | "unknown" | "ci_success" | "ci_failure" | "ci_running" | "conflict";
```

| 関数 | 入力 | 結果 |
| --- | --- | --- |
| `deriveTags(task)` | `TaskView` | 札の配列。並びは下書き、承認(または不明)、CI、競合。課題と完了したものは空 |
| `tagRank(tag)` | 札 | 順位。小さいほど上。競合 0、CI ✗ 1、要修正 2、不明 3、CI … 4、未承認 5、下書き 6、承認済み 7、CI ✓ 8 |
| `topRank(task)` | `TaskView` | 持つ札の順位の最小。札がなければ無限大(最後) |
| `matchesTags(task, selected)` | タスク、選んだ札の集合 | 空なら true。空でなければ、`deriveTags` が選んだ札のどれかを含むとき true |
| `countTags(tasks)` | 今見えているタスク | 札ごとの件数(0 も含む9項目) |

`deriveTags` の決め方:

1. `kind` が `issue`、または `closed` が true なら空。
2. `status` が `draft` なら `draft` を先頭に入れる。
3. `review` が `null` なら `unknown` だけを続ける(承認、CI、競合は入れない)。
4. それ以外は、承認(`approved`、`changes_requested`、`unapproved`)を1つ、CI が `null` でなければ CI を1つ、
   `conflict` が true なら `conflict` を入れる。`conflict` が `null` のときは入れない。

## 絞り込みと並び(Webview の変数。保存しない)

| 変数 | 型 | 初期値 |
| --- | --- | --- |
| `selectedTags` | `Set<Tag>` | 空 |
| `sortMode` | `"due"` か `"tags"` | `"due"` |

- 絞り込みの順は、サービスの印、札の順。札の数は、サービスの印で絞ったあと、札では絞る前の集まりから数える。
  選んだ札のせいで、ほかの札の数が0に見えないようにするため(spec.md の「今見えているタスク」の読み方。plan の質問に残した)。
- 札の順: `topRank` の昇順、同じなら期限の順(既存の `sort.ts`)、さらに同じなら `id` の昇順。

## 状態の取得の失敗(`SourceStatus`)

| 項目 | 型 | 中身 |
| --- | --- | --- |
| `reviewFailed` | 真偽値(未設定は false) | 状態の取得が失敗したか、上限に届いて読めないものがある。URL、例外の文、`errors` の文面は持たない |

## 状態の遷移

```mermaid
stateDiagram-v2
  [*] --> 読めていない: 一度も更新していない
  読めていない --> 値あり: 更新で読めた
  値あり --> 値あり: 更新で読み直した
  値あり --> 不明: 更新で読めなかった
  不明 --> 値あり: 次の更新で読めた
  値あり --> 札なし: マージされた、閉じられた
  不明 --> 札なし: マージされた、閉じられた
```
