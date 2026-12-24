# Implementation Plan: 呼び出しの上限の扱い(rate-limit-handling)

**Branch**: `006-rate-limit-handling` | **Date**: 2026-12-24 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/006-rate-limit-handling/spec.md`

## Summary

3サービスの返事のヘッダーから、上限(429、上限の 403、残り 0)を判定し、待つ時間を画面のエラー行に出す。残り 0 では、
その返事の中身を使い、その取得元のあとの呼び出しをやめる。取得元ごとの呼び出し数を出力チャネルに1行で出す。
作り方は [docs/](../../docs/README.md) が決めているので、この計画は差分だけを書く。

- 判定と待つ時間は `src/core/rate-limit.ts` の純粋な関数に1か所だけ置く(FR-002、FR-005、FR-009、FR-010)。
  ヘッダーは、小文字の名前の辞書にして渡す
- 呼び出しの数と残りは、取得元ごとの `CallMeter`(`src/adapters/http.ts`)が持つ。`requestJson` が1回呼ぶたびに数え、
  残りが 0 なら `exhausted` を立てる。ページ送り、コメント、状態の読み取りは、`exhausted` なら次を呼ばない(FR-004)
- 429 と上限の 403 は、`SourceError` に `waitMinutes` を足して投げる(`kind: "rateLimit"`)。上限でない 403 は今の `auth` のまま(FR-002)
- 取得元をまたぐ止め方(FR-011)は、1回の更新ごとに作る `RateLimitGate`(メモリだけ)が持つ。保存しない
- 出力チャネルの行は `src/core/usage-line.ts` の純粋な関数で作る。書く前に既存の `***` への置き換えを通す(FR-008)
- 調べたこと: [research.md](research.md)、型と関数: [data-model.md](data-model.md)、
  取得の約束: [contracts/rate-limit.md](contracts/rate-limit.md)、確かめ方: [quickstart.md](quickstart.md)

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26([docs/技術スタック.md](../../docs/技術スタック.md))

**Primary Dependencies**: 実行時の追加依存なし

**Storage**: `cache.json`(版 4)は変えない。待つ時間、`CallMeter`、`RateLimitGate` は保存しない

**Testing**: Vitest(ユニット)、fast-check(判定、待つ時間、残りの値の検査)、MSW(ヘッダー付きの返事の差し替え)、
ExTester(E2E)。StrykerJS の範囲に `src/core/rate-limit.ts` と `src/core/usage-line.ts` を入れる

**Target Platform**: VS Code 1.100 以上。001 と同じ

**Project Type**: VS Code 拡張機能(既存の1パッケージ)

**Performance Goals**: 001 と同じ。呼び出しを減らす方向の変更で、数値の閾値は設けない

**Constraints**: 読み取りだけ。自動の再試行と待機はしない(FR-007)。エラーの文と出力チャネルの行に、URL、クエリ、トークン、
返事の生のヘッダー値を入れない。製品のコードにテスト用の分岐を入れない

**Scale/Scope**: 要件 FR-001〜FR-011、シナリオ2つ。001〜005 の画面、取得、札の決まりは変えない

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | 行とエラー文は、取得元の表示名(ホストとパス)、数、分だけから作る。ヘッダーの値は、整数に直せたものだけを使い、生の文字列を出さない(FR-006、FR-008) |
| II 読み取り専用 | 合格 | 呼び出しを減らすだけ。新しい呼び出しも書き込みもない |
| III 更新を押したときだけ | 合格 | 自動の待機と再試行を作らない。上限のあとの呼び出しをやめる(FR-004、FR-007) |
| IV テスト | 合格 | 判定、待つ時間、行の形はユニットとプロパティ。シナリオ2つに E2E を1つずつ([quickstart.md](quickstart.md))。テスト用の分岐なし |
| V 品質ゲート | 合格 | 13の検査をそのまま通す。`pdd-verify` は実装後、PR の前 |
| VI シンプルさ | 合格 | 依存0、保存する項目の追加0。新しい画面の部品なし(既存のエラー行に文を足す) |
| 技術スタックの制約 | 合格 | 変更なし |

設計後の再判定(2026-12-24): 合格。[data-model.md](data-model.md) に保存する項目はなく、
[contracts/rate-limit.md](contracts/rate-limit.md) に新しい `postMessage` の種類はない(`SourceStatus.error` に `waitMinutes` を足すだけ)。
違反はないので Complexity Tracking は空。

## Design Feedback

*GATE: Every row must have a design PR before /speckit.tasks, and be merged before this feature's PR is merged.
Write "None" in a row when nothing changes.*

[spec.md](spec.md#design-feedback) の5行は、設計 PR #46 がすべて引き受ける。この計画で新しく出た行はない。
同じ内容を2か所に書かないため、ここには、spec.md の行との対応だけを置く。

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| product-model/ | spec.md の行1(`stop-before-all-changes-arrive`) | 計画で新しい変更なし。spec.md の行のとおり | #46 | proposed |
| docs/ | spec.md の行2〜5(全体構成.md、外部API.md) | 計画で新しい変更なし。計画は、その行の決まりのとおりに作る | #46 | proposed |
| constitution | なし | None | - | - |

## Project Structure

### Documentation (this feature)

```text
specs/006-rate-limit-handling/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── rate-limit.md
└── tasks.md             # /speckit.tasks が作る(この計画では作らない)
```

### Source Code (repository root)

```text
src/
├── core/
│   ├── rate-limit.ts    # 新規。判定、待つ時間、残りの値の検査(純粋)
│   ├── usage-line.ts    # 新規。呼び出し数の行(純粋)
│   ├── errors.ts        # waitMinutes を足し、あと n 分の文を作る
│   └── messages.ts      # SourceStatus.error に waitMinutes、CommentStatus に rateLimited
├── adapters/
│   ├── http.ts          # CallMeter、ヘッダーの読み取り、429 と上限の 403 の変換
│   ├── backlog.ts、github.ts、gitlab.ts、github-projects.ts、comments.ts、review-*.ts
│   │                    # exhausted のとき次の呼び出しをやめる。呼び出しの種類を渡す
│   └── types.ts         # FetchOptions で CallMeter を受け渡す
└── extension/
    ├── refresh.ts、refetch.ts   # RateLimitGate を使い、残り 0 で止まった結果を表のとおり反映する
    └── commands.ts      # 更新ごとに RateLimitGate を作り、行を出力チャネルへ書く

test/
├── unit/、property/     # rate-limit、usage-line、errors、refresh(表の5行)
├── fake-api/            # ヘッダー(残り、待つ秒数)を付けられるようにする
└── e2e/                 # 2シナリオ
```

**Structure Decision**: 既存の1パッケージの構成のまま。新しい純粋な部品は `src/core/` に2つだけ足し、通信は既存の `http.ts` に置く。

## Complexity Tracking

違反なし。
