# Contract: コメントの取得

呼び方の正本は [docs/外部API.md](../../../docs/外部API.md#本文とコメントつながりを見つけるため)。
ここには、アダプターと流れの間の約束だけを書く。

## 入口

| 項目 | 中身 |
| --- | --- |
| 関数 | `fetchComments(source, token, since)`(`src/adapters/comments.ts`) |
| 入力 | 取得元、トークン、続きの位置(`commentsSince`。最初からなら `null`) |
| 結果 | `{ refs: Map<タスクの id, 参照[]>, next: string \| null, status: "done" \| "partial" }` |
| 失敗 | `SourceFailure` を投げる(課題の取得と同じ種類) |

- 結果に、コメントの文を入れない。アダプターの中で `extractRefs` を呼び、文は捨てる(FR-008)。
- `status` が `partial` のときの `next` は、読んだところまで。`done` のときは、読んだ最後の位置(何も読まなければ入力のまま)。
- GitHub の Projects の取得元は、呼ばずに `{ refs: 空, next: since, status: "done" }` と同じに扱う(FR-004)。

## 流れとの約束

| 場面 | 流れの動き | 要件 |
| --- | --- | --- |
| 更新で課題が成功 | コメントを読み、`commentRefs` に足し、`commentsSince` を `next` にする | FR-003、FR-005 |
| 更新で課題が失敗 | コメントは読まない | FR-003 |
| コメントが失敗 | 課題の控えは残し、`commentRefs` と `commentsSince` は前のまま。`SourceStatus.comments` を `failed` にする | FR-007 |
| コメントが `partial` | そこまでを使い、`SourceStatus.comments` を `partial` にする | FR-006 |
| 全部取り直しの1回目 | `since` を `null` で読み、成功したら、`commentRefs` を置き換え、`commentsSince` を `next` にする。失敗なら前のまま | FR-005 |
| 全部取り直しの2回目以降 | `commentsSince` から読み、足す | FR-005 |

## 守ること

- 通信は `requestJson` を通す(通信先の検査、リダイレクトの拒否、次のページは同じホストの `https://` だけ、トークンは取得元の行だけ)。
- コメントのページは、課題のページと別に数え、取得元ごとに1回の取得で20ページまで(`PAGE_LIMIT`)。
- 参照の URL へはアクセスしない(FR-008)。
