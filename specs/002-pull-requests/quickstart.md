# Quickstart: 動作の確かめ方

コマンドの正本は [docs/品質.md](../../docs/品質.md#品質ゲート)。準備と手順は
[001 の quickstart](../001-mvp-task-board/quickstart.md) と同じ。偽の API は 127.0.0.1 で立てる。外部には接続しない。

## 確かめる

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
| `switch-task-view/list-pull-requests-only` | FR-001〜FR-010 | 3種類が混ざり、「課題」「PR」「MR」と状態が出る。マージ済みと閉じたものは後ろ。ガントに PR と MR が出ず、案内の n が合う |
| `switch-task-view/hide-a-service` | FR-010 | GitHub の印を外すと、案内の n が見せているサービスの分だけになる |
| `switch-task-view/switch-between-gantt-and-list` | FR-010 | PR も MR もないとき、案内が出ない |
| `refetch-all-tasks/refetch-every-task` | FR-014 | 元で消えたマージリクエストが消える |
| `refetch-all-tasks/refetch-in-several-rounds` | FR-006 | 2回目が、マージリクエストの途中から続く |
| `refetch-all-tasks/keep-tasks-when-a-refetch-fails` | FR-014 | 失敗しても PR と MR が前回のまま残る |
| `view-project-tasks/view-a-project-never-refreshed` | FR-011 | 版 1 の控えで起動すると、「まだ一度も更新していない」状態になる |
| `open-original-task/open-a-task-in-its-service` | FR-013 | PR の題名から、取得元のホストが合うときだけ開く |

ユニットとプロパティで、FR-005 の状態の写し、FR-006 の控えの検査、FR-009 の並びを確かめる。
