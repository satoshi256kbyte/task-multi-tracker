# Quickstart: 動作の確かめ方

コマンドの正本は [docs/品質.md](../../docs/品質.md#品質ゲート)。準備と手順は
[001 の quickstart](../001-mvp-task-board/quickstart.md) と同じ。偽の API は 127.0.0.1 で立て、外部には接続しない。
合否は終了コードで決める。

```text
pnpm run format:check && pnpm run lint && pnpm run typecheck
pnpm run test:coverage
pnpm run package
pnpm run test:e2e
```

## 確認の対応

| シナリオの id | 主な要件 | E2E で見ること |
| --- | --- | --- |
| `refresh-project-tasks/stop-before-all-changes-arrive` | FR-001〜FR-007、FR-011 | 取得元2つの片方が 429(待つ秒数つき)。エラー行に「あと n 分」、断られた取得元は前回のまま、もう片方は新しくなる。残り 0 の返事で、次のページとコメントと状態を呼ばず、取れた分が出て最終更新は進まない。同じ取得元を使う2つの案件で、2つ目の案件は呼ばない。時間が残っていても、更新を押すと呼ぶ |
| `refresh-project-tasks/keep-tasks-when-a-service-fails` | FR-002 | 残りも待つ秒数もない 403 は、上限ではなく、トークンの期限切れか権限不足と出る |

ユニットとプロパティで、FR-002 と FR-010 の判定(3サービス、GitLab の 403 の `Retry-After` は上限にしない)、
FR-005 と FR-009 の待つ時間(`null` か 1〜1,440)、FR-008 の行の形と残りの値の検査、
spec.md の表の5行の控えの扱いを確かめる。User Story 3(FR-008〜FR-010)は製品モデルのシナリオを持たないので、
E2E ではなく、ユニットとプロパティで足りる。

## 手動で確かめること

1. 本物の GitHub、GitLab、Backlog で、更新後の出力チャネルに1行ずつ出て、ヘッダーが読めるときは「残り」が付く。
2. 出力チャネルの行に、URL、`apiKey`、トークンが入っていない。
