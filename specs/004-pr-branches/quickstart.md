# Quickstart: 動作の確かめ方

コマンドの正本は [docs/品質.md](../../docs/品質.md#品質ゲート)。001 の
[quickstart.md](../001-mvp-task-board/quickstart.md) の準備のあとに行う。外部のサービスには接続しない。
合否は終了コードで決める。

```text
pnpm run format:check && pnpm run lint && pnpm run check:read-only && pnpm run typecheck
pnpm run test:coverage
pnpm run package
pnpm run test:e2e
```

## シナリオと確認の対応

| シナリオの id | 受け入れシナリオ | 主な要件 | E2E で見ること |
| --- | --- | --- | --- |
| `switch-task-view/see-pull-requests-under-their-tasks` | US1-1、US1-2、US1-4 | FR-010〜FR-013 | 本文に課題の URL を書いた PR が課題のすぐ下に出る。完了、つながらないものは出ず、一覧には出る。期限が近い課題の枝が上 |
| 同上 | US1-3、US1-5、US1-6 | FR-013〜FR-015 | 2つの課題の下に同じ MR が出る。「ほかの PR と MR は一覧に出ています(n件)」が出る。サービスの印を外すと枝も隠れる |
| `switch-task-view/see-pull-request-states-at-a-glance`(アイコンと `branch-badges` の置き場所だけ) | US1-1 | FR-012、SC-001 | 枝の行の左にサービスと種類のアイコン、題名の右に空の `branch-badges`。課題の行とリストへの適用は 005 |
| 同上 | US2-1、US2-2 | FR-011、FR-012 | コメントにだけある参照の枝に「コメントで言及」が出る。本文にもあれば出ない |
| `refresh-project-tasks/read-comments-in-batches` | US2-1、US2-6 | FR-003、FR-004、FR-008 | 偽の API へのコメントの呼び出しが、取得元ごとにまとめた回数だけ。控えにコメントの文がない |
| 同上 | US2-3、US2-4 | FR-006、FR-007 | 上限に届くと案内の1行が出て、もう一度押すと続きから読む。失敗しても課題は新しくなり、案内の1行が出る |
| `refetch-all-tasks/refetch-in-several-rounds` | US2-5 | FR-005 | 1回目で読み直し、2回目以降は続きから足す。1回目の失敗では前のまま |

E2E は、偽の API(127.0.0.1)の返事を、シナリオごとに差し替える。差し替えた範囲は、テストの説明に書く。
次の受け入れシナリオは、E2E で作りにくいので、ユニットとプロパティで確かめる。

| 受け入れシナリオ | 確かめ方 |
| --- | --- |
| 参照の形、50件、10,000文字(FR-001、FR-002) | `refs.ts` のユニットとプロパティ |
| ホスト違いの課題キー(エッジケース) | `links.ts` のユニット |
| 別のホストへのリダイレクト、`https://` 以外の次のページ(SC-007) | コメントの取得のユニット(MSW) |
| コメントの文が残らない(SC-005) | 取得結果、控え、エラーの文に、文が入らないことのユニット |

## プロパティ

| 決まり | 場所 |
| --- | --- |
| どんな文字列でも、参照は `id` の形か `backlog-key:` の形だけで50件以内 | `test/property/refs.property.test.ts` |
| 10,000文字を超えても、先頭の10,000文字だけで決まる | 同上 |
| つながりは、タスクの順番を入れ替えても変わらない | `test/property/links.property.test.ts` |
| どの PR と MR も、枝に出る数は、つながった課題の数と同じ | 同上 |
| 課題どうし、PR どうしでは、枝ができない | 同上 |
| 何回に分けて読んでも、`commentRefs` が1回で読んだときと同じ | `test/property/comment-chunks.property.test.ts` |
