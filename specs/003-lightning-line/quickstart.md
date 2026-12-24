# Quickstart: 動作の確かめ方

コマンドの正本は [docs/品質.md](../../docs/品質.md#品質ゲート)。001 の
[quickstart.md](../001-mvp-task-board/quickstart.md) の準備のあとに行う。外部のサービスには接続しない。
合否は終了コードで決める。

```text
pnpm run format:check && pnpm run lint && pnpm run typecheck
pnpm run test:coverage
pnpm run package
pnpm run test:e2e
```

## シナリオと確認の対応

| シナリオの id | 受け入れシナリオ | 主な要件 | E2E で見ること |
| --- | --- | --- | --- |
| `switch-task-view/see-delays-with-lightning-line` | US1-1、US1-2、US1-4 | FR-001〜FR-005、FR-007 | 遅れのタスクで線が曲がり「遅れ n 日」が出る。完了と期限が今日以降だけなら曲がらず、文字も出ない |
| 同上 | US2-1、US2-2 | FR-008、FR-009 | 切り替えで線と文字が消え、今日の縦線は残る。偽の API への通信は0回。パネルを開き直すと線が出る |
| 同上 | US2-3 | FR-011 | 一覧では線も切り替えも出ない。ガントに戻すと状態のまま出る |

E2E は、期限を実行日からの相対で作る(今日を渡す口は製品に置かない。research.md の R-02)。
次の受け入れシナリオは、E2E で作りにくいので、ユニットとプロパティで確かめる。

| 受け入れシナリオ | 確かめ方 |
| --- | --- |
| US1-3(今日が期間の後) | `lightning.ts` のユニット。今日を引数で渡す |
| US2-4(実在しない日付) | `lightning.ts` と `gantt.ts` のユニット。`NaN` と 9999 超が出ない |

## プロパティ

| 決まり | 場所 |
| --- | --- |
| 各点は 0〜100% の中 | `test/property/lightning.property.test.ts` |
| 完了したタスクの点は今日の縦線の上 | 同上 |
| タスクの順番を入れ替えても、タスクごとの点は同じ | 同上 |
