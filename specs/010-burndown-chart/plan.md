# Implementation Plan: バーンダウンチャート(burndown-chart)

**Branch**: `010-burndown-chart` | **Date**: 2026-12-25 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/010-burndown-chart/spec.md`

## Summary

タスクに完了日(`closedAt`)を足し、3サービスの取得で取る。課題の画面の見せ方に「バーンダウン」を足し、
日ごとの残りと理想の線を、純粋な関数で計算して SVG の折れ線で描く。更新ごとの残りは保存しない。
作り方は [docs/](../../docs/README.md) が決めているので、この計画は差分だけを書く。

- 計算は `src/core/burndown.ts` の純粋な関数1つに置く(FR-002〜FR-005、FR-007、FR-009)。入力は課題の `TaskView` の一部と「今日」
- 完了日は、各アダプターが応答の項目から取り、`normalizeTask` が `YYYY-MM-DD` か `null` にそろえる(FR-006)。追加の呼び出しはしない
- 控えは版 5 に上げる(`closedAt` を足した版。[docs/データ構造.md](../../docs/データ構造.md#控えcachejson)が決めている)。
  版 4 の控えは使わず、利用者は全部取り直す
- Webview は、サービスの印を外すたびに、手元の `TaskView` から同じ関数で数え直す(FR-008)。`TaskView` に `closedAt` を足す
- 描画は `src/webview/render.ts` に SVG(既存のガントと同じ作り方)。文字は `textContent`、属性は数値だけ(FR-011)
- 調べたこと: [research.md](research.md)、型と関数: [data-model.md](data-model.md)、
  画面とのやり取り: [contracts/burndown.md](contracts/burndown.md)、確かめ方: [quickstart.md](quickstart.md)

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26([docs/技術スタック.md](../../docs/技術スタック.md))

**Primary Dependencies**: 実行時の追加依存なし(チャートは自前の SVG。グラフのライブラリは入れない)

**Storage**: `cache.json` を版 5 にし、タスクに `closedAt` を足す。日ごとの残り、点、理想の線は保存しない(FR-004、SC-006)

**Testing**: Vitest(ユニット)、fast-check(残り、理想の線、完了日の形)、MSW(3サービスの完了日)、
ExTester(E2E)。StrykerJS の範囲は `src/core/**` に入るので `burndown.ts` も対象

**Target Platform**: VS Code 1.100 以上。001 と同じ

**Project Type**: VS Code 拡張機能(既存の1パッケージ)

**Performance Goals**: 期間は 3,660 日まで。課題 N 件、日数 D 日で、完了日ごとに数えた累積から 1 回で作り、計算量は O(N + D)

**Constraints**: 読み取りだけ。切り替えとサービスの印では通信しない(FR-008)。完了日は応答の項目だけから取る(FR-006)。
製品のコードにテスト用の分岐を入れない

**Scale/Scope**: 要件 FR-001〜FR-011、シナリオ1つ(`switch-task-view/see-burndown-chart`)と既存シナリオ4つの追加確認。001〜009 の決まりは変えない

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | 完了日は日付だけで、トークンも URL も持たない。チャートの注記は件数だけ(FR-007、FR-011) |
| II 読み取り専用 | 合格 | 新しい呼び出しも書き込みもない。既存の読み取りの応答の項目を使うだけ(FR-006) |
| III 更新を押したときだけ | 合格 | 切り替えとサービスの印は Webview の中だけで数え直す。取りに行かない(FR-008、SC-005) |
| IV テスト | 合格 | 計算、完了日のそろえ方、控えの形はユニットとプロパティ。シナリオ `see-burndown-chart` に E2E を1つ、取得系の2シナリオに完了日の確認を足す([quickstart.md](quickstart.md))。テスト用の分岐なし |
| V 品質ゲート | 合格 | 13の検査をそのまま通す。実装後、PR の前に、spec、plan、tasks とコードと docs の食い違いを `/speckit.analyze` の形で確かめる(`pdd-verify` は PR #55 で外れた) |
| VI シンプルさ | 合格 | 依存0。保存する項目は `closedAt` の1つだけ。ボタン1つと SVG 1つを足すだけ |
| 技術スタックの制約 | 合格 | 変更なし |

設計後の再判定(2026-12-25): 合格。[data-model.md](data-model.md) の保存は `closedAt` だけで、
[contracts/burndown.md](contracts/burndown.md) に新しい `postMessage` の種類はない(`TaskView` に1項目を足すだけ)。
違反はないので Complexity Tracking は空。

## Design Feedback

*GATE: Every row must have a design PR before /speckit.tasks, and be merged before this feature's PR is merged.
Write "None" in a row when nothing changes.*

[spec.md](spec.md#design-feedback) の8行は、設計 PR #60(マージ済み)が引き受けた。
同じ内容を2か所に書かないため、1行目は対応だけを置く。2行目以降が、この計画で新しく出た行(人が承認してから設計 PR で直す)。2行目と3行目は設計 PR #62(マージ済み)が引き受けた。

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/ と docs/(製品の記述) | spec.md の8行(機能-見せ方の切り替え.md、製品のデータ.md、データ構造.md、外部API.md、画面構成.md、機能-案件の課題の更新.md、機能-課題の全部の取り直し.md、セキュリティ.md、品質.md) | 計画で新しい変更なし。計画は、その行の決まりのとおりに作る | #60 | merged |
| docs/画面構成.md | 「課題の画面」のバーンダウンチャートの項と「Webview とのやり取り」 | 「Webview へは、点の配列と、みなした件数を送る」を、「Webview は `TaskView`(`closedAt` を足す)から、同じ純粋な関数で数え直す。点の配列は送らない」に直す。サービスの印を Webview の中だけで切り替える決まり(同じ節の前の行)と、送る形が食い違うため。あわせて `TaskView` に `closedAt` を足す | #62 | merged |
| docs/品質.md | 「プロパティベーステストで確かめる決まり」の「バーンダウンの理想の線」 | 「最初の日は、その日の残りと同じ」は、期間が2日以上のときの決まりと書く。期間が1日だけのときは、理想の線は 0(最後の日の決まりを優先)。1日だけでは、2つの決まりが両立しないため | #62 | merged |
| constitution | None | None | - | - |

## Project Structure

### Documentation (this feature)

```text
specs/010-burndown-chart/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── burndown.md
├── checklists/
└── tasks.md             # /speckit.tasks が作る(この計画では作らない)
```

### Source Code (repository root)

```text
src/
├── core/
│   ├── burndown.ts      # 新規。期間、日ごとの残り、理想の線、みなした件数(純粋)
│   ├── types.ts         # Task に closedAt、CacheFile を版 5 に
│   ├── normalize.ts     # RawTask に closedAt。課題で closed のときだけ toDate して Task へ
│   ├── messages.ts      # TaskView は Task から継ぐので、型の変更はなし
│   └── view-state.ts    # toView に closedAt を足す
├── adapters/
│   ├── backlog.ts       # closedAt は null(応答に項目がない。CSV も同じ)
│   └── github.ts、github-projects.ts、gitlab.ts   # closed_at / closedAt を RawTask へ
├── storage/
│   └── cache.ts         # 版 5。closedAt は有効な日付か null、外れたら null(控え全体は捨てない)
└── webview/
    └── render.ts        # 見せ方に "burndown"、SVG の描画、凡例と注記、理由の文

test/
├── unit/、property/     # burndown、normalize(closedAt)、cache(版 5)、adapters(3サービス)、webview-render
├── fake-api/            # 3サービスの応答に closed_at / closedAt を付けられるようにする
└── e2e/                 # switch-task-view/see-burndown-chart を新規。取得系の2シナリオに完了日の確認を足す
```

**Structure Decision**: 既存の1パッケージの構成のまま。新しい純粋な部品は `src/core/burndown.ts` の1つだけ。通信は既存のアダプターに1項目を足すだけで、
新しい呼び出しは作らない。描画は既存の `render.ts` に足し、グラフのライブラリは入れない。

## Complexity Tracking

違反なし。
