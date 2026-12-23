# Implementation Plan: 担当者の名寄せ(assignee-matching)

**Branch**: `002-assignee-matching` | **Date**: 2026-12-23 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/002-assignee-matching/spec.md`

## Summary

[001-mvp-task-board](../001-mvp-task-board/plan.md) の課題の一覧の「担当」に、名寄せした名前を出す。
名寄せは見せるときの処理にする。控えは変えず、通信もしない。

- 製品の決まり: [match-assignees](../../product-model/capabilities/match-assignees/capability.md)
- 決め方、設定: [docs/データ構造.md](../../docs/データ構造.md#担当者の名寄せ)
- コマンド、一覧: [docs/画面構成.md](../../docs/画面構成.md#課題の画面)

作りは、純粋関数1つ(`src/core/assignee.ts`)、設定の読み取り(`src/config/settings.ts` に足す)、
`state` メッセージに2項目を足す(`src/core/view-state.ts`)、コマンド1つ(`src/extension/`)の4つ。
spec と docs/ の間の隙間は [research.md](research.md) に記録する。

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26(001 と同じ)

**Primary Dependencies**: 追加なし。VS Code の `window.createQuickPick` を使う

**Storage**: 追加なし。`cache.json` は変えない(担当は元の表記のまま持つ)

**Testing**: Vitest、fast-check(`core/assignee.ts`)、ExTester(E2E)。[quickstart.md](quickstart.md) に対応表

**Target Platform**: 001 と同じ

**Project Type**: VS Code 拡張機能(001 に足す)

**Performance Goals**: 全案件の保存済みの課題(001 の規模で数千件)の名寄せが、描画のたびに体感の遅れなく終わること。
数値の閾値は設けない([research.md](research.md) R-06)

**Constraints**: 通信0回(SC-004)。通知に設定の値を入れない(SC-005)。文字は `textContent` と QuickPick の文字として扱う

**Scale/Scope**: 3 Capability シナリオ、FR-001〜FR-011

## Constitution Check

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | 担当者の文字は `textContent` で入れ、QuickPick では `$(` を文字にする(FR-009)。設定の検査の通知は場所だけ(FR-010) |
| II 読み取り専用 | 合格 | 外部へ通信しない。新しい外部リンクなし |
| III 更新を押したときだけ | 合格 | 名寄せは保存した控えと設定から計算するだけ。設定を直したときの描き直しも通信しない(FR-008) |
| IV テスト | 合格 | `assignee.ts` はユニットとプロパティ。E2E は3シナリオに1つずつ([quickstart.md](quickstart.md))。製品のコードにテスト用の分岐を入れない |
| V 品質ゲート | 合格 | docs/品質.md の検査を通す。実装後、PR の前に `pdd-verify` |
| VI シンプルさ | 合格 | 実行時の依存0、控えの形は変えず、編集画面は作らない |
| 技術スタックの制約 | 合格 | 変更なし |

設計後の再判定(2026-12-23): 合格。[data-model.md](data-model.md) で控えの型が変わらないこと、
[contracts/](contracts/) で Webview へ渡す値が文字列だけであることを確かめた。違反はないので Complexity Tracking は空。

## Design Feedback

*GATE: Every row must have a design PR before /speckit.tasks, and be merged before this feature's PR is merged.*

docs/ の1〜7行目は spec.md の Design Feedback と同じ内容で、設計の PR #16
(open、未マージ)が持つ。8行目は、この計画で見つけた隙間で、spec.md の表にも足し、#16 が持つ。product-model/ の変更はない。

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/ | データ構造.md「担当者の名寄せ」 | 「最初に見つかった表記」を、組の元の表記の辞書順(コードポイント順)で最小のものにする。自動の比べ方の対象は全案件の保存済みの課題、`name` は照合しない | #16 | proposed |
| docs/ | データ構造.md「担当者の名寄せ」 | そろえた文字列が空になる表記は、自動の比べ方の対象にせず、元の表記のまま別の人にする | #16 | proposed |
| docs/ | データ構造.md「担当者の名寄せ」 | 取り除く「半角の記号」を ASCII の記号に決める。担当者の文字列の長さの上限(100文字)を書く | #16 | proposed |
| docs/ | データ構造.md「taskMultiTracker.members」 | `name` が重なるときは上を残す。`accounts` の要素の型と空、`members` の型の不正の扱い。通知の場所の書式 | #16 | proposed |
| docs/ | データ構造.md「taskMultiTracker.members」、セキュリティ.md | `members` を `"scope": "application"` にし、ワークスペースの設定で上書きさせない | #16 | proposed |
| docs/ | 画面構成.md「課題の画面」 | 設定の対応表を直したら、開いている一覧を描き直す。名寄せの一覧の対象、0件のときの通知文、同じ表示名の別人は別の行にしてサービスを併記する | #16 | proposed |
| docs/ | 画面構成.md「課題の画面」、セキュリティ.md | QuickPick で `$(` を文字のまま出す。自動でまとめた組の担当は、ツールチップに元の表記とサービスを出す | #16 | proposed |
| docs/ | データ構造.md「担当者の名寄せ」、画面構成.md「Webview とのやり取り」 | 名寄せの関数の形を、`resolveAssignee(assignee, members)` の1件ずつから、全課題の担当者を受け取る「索引を作る関数」と「索引で1件を引く関数」に直す(自動の比べ方は他の課題を見ないと決まらないため)。`state` の課題に `assigneeName` と `assigneeTip` を足す([research.md](research.md) R-01、R-05) | #16 | proposed |

## Project Structure

### Documentation (this feature)

```text
specs/002-assignee-matching/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── assignee-matching.md
├── checklists/
└── tasks.md             # /speckit.tasks が作る(この計画では作らない)
```

### Source Code (repository root)

```text
src/
├── core/
│   ├── assignee.ts       # 新規。そろえる、索引を作る、1件を引く、人ごとの一覧を作る(VS Code 非依存)
│   ├── messages.ts       # TaskView に assigneeName、assigneeTip を足す
│   └── view-state.ts     # buildState に索引を渡し、課題ごとに名前を決める
├── config/settings.ts    # members の読み取りと検査を足す(globalValue だけ)
├── extension/
│   ├── activate.ts       # members を読み、設定が変わったら描き直す。コマンドを登録
│   └── assignees-command.ts  # 新規。taskMultiTracker.showAssignees(QuickPick)
└── webview/render.ts     # 「担当」を assigneeName で出し、assigneeTip をツールチップにする
package.json              # コマンドと members の設定(scope: application)を足す
test/
├── unit/assignee.test.ts  property/assignee.property.test.ts
└── e2e/match-assignees/   # シナリオの id と同名
```

**Structure Decision**: 001 の構成のまま。依存の向きも同じ(`extension` から他へだけ。`core` は何にも依存しない)。

## Complexity Tracking

違反なし。
