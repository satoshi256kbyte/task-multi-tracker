# Implementation Plan: イナズマ線(lightning-line)

**Branch**: `003-lightning-line` | **Date**: 2026-12-24 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/003-lightning-line/spec.md`

## Summary

課題の画面のガントに、今日の縦線とイナズマ線を重ねる。位置の計算は、通信しない純粋な関数を `src/core/` に1つ足す。
描画と切り替えは `src/webview/` の中だけで行う。拡張機能側、控え、API、メッセージの型は変えない。

- 画面の決まり: [docs/画面構成.md](../../docs/画面構成.md#課題の画面)(設計の PR #25 で更新)
- 品質の決まり: [docs/品質.md](../../docs/品質.md)(イナズマ線の位置のプロパティ3つ)
- 調べたこと: [research.md](research.md)
- 型と計算: [data-model.md](data-model.md)
- 画面の部品の約束: [contracts/lightning-line-ui.md](contracts/lightning-line-ui.md)
- 確かめ方: [quickstart.md](quickstart.md)

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26([docs/技術スタック.md](../../docs/技術スタック.md))

**Primary Dependencies**: 追加なし。線は Webview の DOM(`div` と `span`)と SVG で描く。実行時の依存は0のまま

**Storage**: なし。切り替えの状態は Webview の変数だけに置き、保存しない(FR-009)

**Testing**: Vitest(ユニット、jsdom の描画)、fast-check(位置のプロパティ)、ExTester(E2E)。StrykerJS の範囲に新しい
`src/core/lightning.ts` を入れる

**Target Platform**: VS Code 1.100 以上。001 と同じ

**Project Type**: VS Code 拡張機能(既存の1パッケージ)

**Performance Goals**: 001 と同じ。描画のたびに今日を取り直し、タスク数に比例する計算だけにする。数値の閾値は設けない

**Constraints**: 外部通信0回(SC-003)。値は `textContent` と数値の属性だけで入れる(FR-010)。製品のコードにテスト用の分岐を
入れない

**Scale/Scope**: 1案件 2,000 件規模の描画で体感の遅れがないこと。要件 FR-001〜FR-011、シナリオ1つ

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | トークンも URL も扱わない。文字は `textContent`、座標は数値に直して範囲内に収めた値だけを属性に入れる(FR-010) |
| II 読み取り専用 | 合格 | 外部への操作を足さない |
| III 更新を押したときだけ | 合格 | 切り替えは Webview の中だけ。`postMessage` を足さない(FR-009) |
| IV テスト | 合格 | 位置はユニットとプロパティ、画面はシナリオ1つに E2E 1つ([quickstart.md](quickstart.md))。テスト用の分岐なし |
| V 品質ゲート | 合格 | 既存の13の検査をそのまま通す。`pdd-verify` は実装後、PR の前 |
| VI シンプルさ | 合格 | 依存0、保存なし、切り替えの状態は1つの真偽値 |
| 技術スタックの制約 | 合格 | 言語、ビルド、テストは変えない |

設計後の再判定(2026-12-24): 合格。[data-model.md](data-model.md) の型に保存する項目がなく、
[contracts/lightning-line-ui.md](contracts/lightning-line-ui.md) に新しいメッセージがないことを確かめた。違反はないので
Complexity Tracking は空。

## Design Feedback

*GATE: Every row must have a design PR before /speckit.tasks, and be merged before this feature's PR is merged.*

spec.md の「Design Feedback」の3行(設計の PR #25)が、この機能の全部である。plan で新しく出た変更はない。
行の中身は spec.md が正で、ここには重ねて書かない。

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/ | 画面構成.md「課題の画面」 | spec.md の1行目: 隠すのは線と「遅れ n 日」、n はカレンダーの日数、切り替えはガントのときだけ(Q1〜Q3) | #25 | merged |
| docs/ | 画面構成.md「課題の画面」 | spec.md の2行目: 今日が期間の外のときの端、点は期限の日の割合(%)、不正な日付は外す、n の上限 9999 | #25 | merged |
| docs/ | 画面構成.md「課題の画面」 | spec.md の3行目: サービスの印で隠したタスクは含めない、期限が期間の始まりより前の点は 0%(Q4、Q5) | #25 | merged |
| docs/ | 画面構成.md「課題の画面」 | 期限がないタスクは、ガントに出ないからではなく、線の点を持たないから線に含めない、に直す | #27 | proposed |
| product-model/ | - | None | - | - |
| constitution | - | None | - | - |

## Project Structure

### Documentation (this feature)

```text
specs/003-lightning-line/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── lightning-line-ui.md
└── tasks.md             # /speckit.tasks が作る
```

### Source Code (repository root)

```text
src/
├── core/
│   ├── gantt.ts             # 日付の検査を共通の関数にして、不正な日付を「日付なし」にそろえる
│   └── lightning.ts         # 新規: 今日、期間、タスクから点と「遅れ n 日」を返す純粋な関数
└── webview/
    └── render.ts            # 切り替えボタン、今日の縦線、線、「遅れ n 日」を足す

test/
├── unit/                    # lightning の例、render の jsdom
├── property/lightning.property.test.ts
└── e2e/switch-task-view/see-delays-with-lightning-line.test.ts
```

**Structure Decision**: 既存の層(`core`、`webview`)に1ファイルだけ足す。`extension`、`storage`、`adapters` は変えない。
