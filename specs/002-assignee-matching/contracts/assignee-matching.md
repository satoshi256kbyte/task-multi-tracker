# Contract: 名寄せのコマンド、関数、メッセージ

正本は [docs/画面構成.md](../../../docs/画面構成.md#課題の画面) と
[docs/データ構造.md](../../../docs/データ構造.md#担当者の名寄せ)。要点だけ書く。

## コマンド

| id | 通信 | 入力 | 要件 |
| --- | --- | --- | --- |
| `taskMultiTracker.showAssignees` | なし | なし | FR-007 |

- 対象は、全案件の保存済みの課題の担当者と、対応表の人。
- 対象が0件のときは、QuickPick を出さず「名寄せする担当者がいません」を通知する。自動でまとめた組が0件でも、対象があれば一覧を出す(docs/画面構成.md)。
- 選んでも何も起きない(閲覧のみ)。
- `resolve` は、docs/データ構造.md の「決まらなければ `null`」を次の意味に読む(docs/ は変えない)。
  担当 `null` のときだけ `null` を返し、担当なしの意味にする。決まらない担当者は、`null` ではなく元の表記(100文字で切る)を返す。

## 設定

| キー | `scope` | 形 |
| --- | --- | --- |
| `taskMultiTracker.members` | `application` | docs/データ構造.md の表 |

## `core/assignee.ts` の関数

| 関数 | 入力 | 出力 | 要件 |
| --- | --- | --- | --- |
| `normalizeKey(text)` | 文字列 | そろえた文字列 | FR-004 |
| `buildAssigneeIndex(tasks, members)` | 担当とサービスの組の配列、検査済みの対応表 | 索引 | FR-001〜FR-005、FR-011 |
| `resolve(index, assignee)` | 索引、担当(null あり) | `{ name, tip }` | FR-001〜FR-006、FR-009 |
| `listPeople(index)` | 索引 | `Person` の配列(並びは R-09) | FR-007 |

どれも副作用がなく、VS Code に依存しない。

## メッセージ

`state` の課題(`TaskView`)に `assigneeName`、`assigneeTip` を足す。Webview から拡張機能へのメッセージは増えない。
Webview は、どちらも `textContent` と `title` 属性に入れ、`innerHTML` を使わない(FR-009)。
