# Quickstart: 動作の確かめ方

実装後に確かめる手順。コマンドの正本は [docs/品質.md](../../docs/品質.md#品質ゲート)。001 と同じ準備をする
([001 の quickstart](../001-mvp-task-board/quickstart.md))。外部のサービスには接続しない。

## 確かめる

合否は終了コードで決める。

```text
pnpm run format:check && pnpm run lint && pnpm run typecheck
pnpm run test:coverage
pnpm run package
pnpm run test:e2e
```

## シナリオと確認の対応

| シナリオの id | 主な要件 | E2E で見ること |
| --- | --- | --- |
| `match-assignees/match-by-member-table` | FR-001〜FR-003、FR-008 | 3サービスの課題の担当が、メンバーの名前で出る。2案件で同じ名前。偽の API への通信が0回 |
| `match-assignees/match-by-similar-name` | FR-004、FR-007 | 大文字小文字だけ違う表記が1人で出る。コマンドの一覧で組に印が付く。`$(` を含む名前が文字のまま出る |
| `match-assignees/keep-unmatched-assignees-apart` | FR-005、FR-006 | 合わない担当者が元の表記のまま別に出る。記号だけの表記が他と混ざらない。担当なしは空のまま |

## ユニットとプロパティ

| 対象 | 見ること | 要件 |
| --- | --- | --- |
| `normalizeKey` | 空白、ASCII の記号、大文字小文字。全角の記号は残る | FR-004 |
| `buildAssigneeIndex` | 課題の順番を入れ替えても、結果が同じ(プロパティ) | FR-011 |
| `buildAssigneeIndex` | 空になる表記は、どれとも組にならない(プロパティ) | FR-004、SC-006 |
| `readMembers` | 不正な項目を捨て、通知に値が入らない | FR-010、SC-005 |
| `resolve` | 100文字を超える文字列を切って `…` を付ける | FR-009 |
