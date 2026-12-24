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
| `switch-task-view/see-pull-request-states-at-a-glance` | FR-001〜FR-008、FR-017 | 3サービスと3種類のアイコンと名前。下書き、承認3つ、CI 3つ、競合、不明の札。CI なし、計算中の競合、マージ済み、閉じたものに札がない |
| `refresh-project-tasks/refresh-pull-request-states` | FR-009〜FR-016 | 更新の時刻が同じで CI と承認だけが変わると札が変わる。全部取り直しでも読み直す。状態の取得だけを失敗させると「不明」、最終更新が進み、エラー行が1行。旧い版の控えで「まだ一度も更新していない」 |
| `switch-task-view/filter-and-sort-by-pull-request-states` | FR-019〜FR-021 | 札の OR、サービスの印と AND、件数、0 件の札、札の順、札を押しても何も起きない、ガントで帯に操作が出ない、通信0回 |

ユニットとプロパティで、FR-005 の札の決め方、FR-010 の写し(GitHub と GitLab)、FR-015 の控えの検査、FR-016 の統合、
FR-020 の順位、コントラスト比(FR-008、SC-008)を確かめる。色の見え方と大きさは手動で確かめる(明るい、暗いテーマ)。

## 手動で確かめること

1. 明るいテーマと暗いテーマの両方で、札が11pxで読め、アイコンが見える。
2. 本物の GitHub の fine-grained token で `statusCheckRollup` が読める。読めなければ README の権限の表に足す(research R-06)。
