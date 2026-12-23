# Contract: コマンドと設定

正本は [docs/画面構成.md](../../../docs/画面構成.md#コマンド) と
[docs/データ構造.md](../../../docs/データ構造.md#設定settingsjson)。ここは `package.json` に書く内容の要点。

## コマンド

| id | 通信 | 入力 | 受け付けないとき | 要件 |
| --- | --- | --- | --- | --- |
| `taskMultiTracker.open` | なし | 案件、範囲(案件、サービス、取得元) | 一覧にない案件は無視 | FR-001、FR-002、FR-003、FR-019 |
| `taskMultiTracker.refresh` | 見せている範囲の取得元だけ | 案件、範囲 | 実行中なら無視 | FR-004、FR-005、FR-015、FR-016 |
| `taskMultiTracker.refetchAll` | 全案件の全取得元 | なし(確認を出さない) | 実行中なら無視 | FR-006、FR-017 |

## 設定(`contributes.configuration`)

| キー | `scope` | 形 |
| --- | --- | --- |
| `taskMultiTracker.projects` | `application` | docs/データ構造.md の表 |
| `taskMultiTracker.credentials` | `application` | 同上 |

形は JSON Schema と `src/config/` の検査の両方で確かめる。ワークスペースの設定は読まない(FR-020)。

## 通知

案件名、キーの名前、取得元の表示名、HTTP の状態の番号だけで作る。URL、クエリ、設定の値は入れない(FR-014、SC-010)。
