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
| `switch-task-view/see-burndown-chart` | FR-001〜FR-005、FR-007、FR-010、FR-011 | 完了日の違う課題が数件ある案件で「バーンダウン」を選ぶ。実線と理想の線、凡例の2つの文字、みなした件数の注記が出る。PR と MR は数えない。今日で実線が止まる。期限のある課題がない案件は、理由の文が出る |
| `switch-task-view/switch-between-gantt-and-list` | FR-001、FR-008 | 3つの見せ方を順に選び、外部への通信が 0 回 |
| `switch-task-view/hide-a-service` | FR-008 | バーンダウンのまま、1つのサービスの印を外すと、残りのサービスの課題だけで総件数と線が変わる |
| `refresh-project-tasks/refresh-changed-tasks` | FR-006 | 更新のあと、バーンダウンの残りが、偽の API の完了日と合う。完了していない課題と、再び開かれた課題は、残りに数える |
| `refetch-all-tasks/refetch-every-task` | FR-006 | 全部取り直したあと、同じく完了日が反映される |

ユニットとプロパティで、FR-003〜FR-005、FR-007 の計算(期間の端、期間の前後の完了日、1日だけの期間、逆の期間、3,660日超)、
FR-006 の完了日のそろえ方(3サービス、有効でない値は `null`、PR と MR は `null`)、控えの版 5(`closedAt` の検査)、
FR-011 の描画(`textContent`、数値の属性)を確かめる。FR-009 と FR-011 はシナリオ id を持たないので、E2E ではなくユニットとプロパティで足りる。

## 手動で確かめること

1. 本物の GitHub と GitLab で更新し、完了した課題が、完了日の日の終わりから残りに数えられない。
2. Backlog の案件では、完了した課題がみな「みなした課題」の件数に入る。
3. 控えが版 4 のとき、通知が出て、全部取り直したあとにチャートが出る。
