# Implementation Plan: Backlog の CSV の取得元(backlog-csv-source)

**Branch**: `009-backlog-csv-source` | **Date**: 2026-12-25 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/009-backlog-csv-source/spec.md`

## Summary

`csv` を書いた Backlog の取得元を、API ではなくファイルから読む。ファイルの場所の決めと読み込みは `src/adapters/backlog-csv.ts`、
文字の形の判定、行から課題への変換、飛ばす行の判定は `src/core/backlog-csv.ts` の純粋な関数に置く。取得の流れ(控えへの
置き換え、通知、呼び出し数の行)は、001 と 006 の流れに乗せ、CSV の取得元だけ「トークンの確認」と「通信」を通らない。
作り方は [docs/](../../docs/README.md) が決めているので、この計画は差分だけを書く。

- 設定の `csv` は `parseSource`(`src/config/settings.ts`)で検査し、`ResolvedSource.csv`(絶対パス)に直す。
  Backlog の URL の形(`https://<スペース>/projects/<キー>`)だけで判定し、`credentials` もデフォルトのホスト一覧も見ない(FR-013、FR-015)。
  形の違い(Backlog 以外、`.csv` でない、ワークスペースの外、ユーザー設定の相対パス)は、既存の `issues` に載せて案件を出さない
- 取得は `refreshSources` と `refetch` の入口で、`source.csv` があれば `lookupToken` と `confirmBeforeSend` を飛ばし、
  `fetchCsvSource` を呼ぶ。通信の層(`http.ts`、`CallMeter`)は通らない(FR-001、FR-002)
- 読み込みは、`lstat` で通常のファイルかを確かめ、10 MB まで読み(超えたら打ち切り)、開いたファイルの `fstat` の `mtime`(更新時刻)を `fetchedAt` にする
  (FR-004、FR-013)。成功は `complete: true`、`next: null` の `FetchResult` で返し、控えは既存の `applyResult` が丸ごと置き換える。
  データ行0件のときだけ空の `tasks` を返す。ほかの失敗は `SourceFailure` で投げ、前回のまま残す(FR-011)
- 文字は `TextDecoder("utf-8", { fatal: true })` で読み、失敗したら `TextDecoder("shift_jis")`(WHATWG の Shift_JIS は cp932 を含む)で読む(FR-005)
- 行の切り分けは `csv-parse`(同期版)に任せる。依存を1つ足す(research R-02、設計フィードバック行1)
- 参照の取り出しは、既存の `extractRefs`(`src/core/refs.ts`)を使う。件名と詳細は `refs`、コメント列は `commentRefs` に入れる(FR-008)
- 呼び出し数の行は、006 の `formatUsageLine` に CSV 用の形(「CSV を読みました(n 件)」)を足して出す(FR-016)
- 調べたこと: [research.md](research.md)、型と関数: [data-model.md](data-model.md)、
  読み込みの約束: [contracts/csv-source.md](contracts/csv-source.md)、確かめ方: [quickstart.md](quickstart.md)

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26([docs/技術スタック.md](../../docs/技術スタック.md))

**Primary Dependencies**: 実行時に `csv-parse` を1つ足す(7.0.3 に固定。docs/技術スタック.md、research R-02)。それ以外は Node.js の標準(`node:fs`、`node:os`、`node:path`、`TextDecoder`)

**Storage**: `cache.json`(版 4)は変えない。CSV の値、場所、飛ばした行の数は保存しない。`fetchedAt` はファイルの更新時刻

**Testing**: Vitest(行の変換、文字の形、飛ばす行、場所の決め)、fast-check(文字の形と改行の組み合わせで同じ課題になること、
行数の境界、`キー` の形)、ExTester(E2E は、取得元1つにつき CSV1つの流れ。偽の API が0回しか呼ばれないことを確かめる)。
テストの CSV は、作り物の値だけ(FR-018)。StrykerJS の範囲に `src/core/backlog-csv.ts` を入れる

**Target Platform**: VS Code 1.100 以上。001 と同じ

**Project Type**: VS Code 拡張機能(既存の1パッケージ)

**Performance Goals**: 10 MB、10,000 行の CSV を、更新1回の中で読む。数値の閾値は設けない

**Constraints**: 読むだけ。通信しない。通知、ログ、控えにファイルの中身と場所を入れない。コメントの文を控えに入れない。
製品のコードにテスト用の分岐を入れない

**Scale/Scope**: 要件 FR-001〜FR-019、シナリオ1つ。受け入れシナリオ31件。001〜007 の画面、取得、札、設定の読み分けは変えない。
設定の画面(008)は変えない

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | CSV の取得元はトークンを読まない(FR-002)。通知とログに、場所と中身を出さない(FR-012)。値は `textContent`(FR-017) |
| II 読み取り専用 | 合格 | ファイルは読むだけで、書かない、動かさない、消さない。通信は0回 |
| III 更新を押したときだけ | 合格 | ファイルを読むのは、更新と全部取り直すを押したときだけ。起動時と画面を開いたときには読まない |
| IV テスト | 合格 | 変換、文字の形、行の飛ばし方はユニットとプロパティ。シナリオ1つに E2E を1つ。テスト用の分岐なし。文書や CSV の書式を読む検査用シェルは作らない |
| V 品質ゲート | 合格 | `docs/品質.md` の品質ゲートの検査(13項目)をそのまま通す。製品モデルとの対応は、要件にシナリオの id のリンクを張ること(docs/品質.md)。Markdown は markdownlint-cli2。`csv-parse`(7.0.3)は OSV-Scanner の対象に入る |
| VI シンプルさ | 合格 | サーバーなし、控えの項目の追加0。依存は1つだけ。研究 R-02 で、自作との比較を記録した |
| 技術スタックの制約 | 要確認 → 合格 | 「実行時の依存」の一覧が docs/技術スタック.md にないため、依存の追加は設計フィードバック行1として設計 PR に出す(下) |

設計後の再判定(2026-12-25): 合格。[data-model.md](data-model.md) に保存する項目はなく、[contracts/csv-source.md](contracts/csv-source.md)
に新しい `postMessage` の種類はない。違反はないので Complexity Tracking は空。

## Design Feedback

*GATE: Every row must have a design PR before /speckit.tasks, and be merged before this feature's PR is merged.
Write "None" in a row when nothing changes.*

[spec.md](spec.md#design-feedback) の DF-1〜DF-5 は、設計 PR #56 がすべて引き受ける。同じ内容を2か所に書かないため、
ここには、この計画で新しく出た行と、spec.md の行との対応だけを置く。

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/ | spec.md の DF-1〜DF-5(データ構造.md、外部API.md、セキュリティ.md) | 計画で新しい変更なし。計画は、その行の決まりのとおりに作る | #56 | merged |
| docs/技術スタック.md | 実行時の依存(新しい行) | CSV の行の切り分けに `csv-parse`(同期版、7.0.3 に固定)を使うと書く。理由は、引用符の中の改行と `""` の扱いを自作しないため。自作と比べた結果は research R-02 | #56 | merged |
| docs/全体構成.md | エラーの扱い | CSV の取得元のエラーの種類(`csvUnreadable`、`csvShape`)は、通知の文だけ決まりに足す。文は取得元の名前と「読めない」「形が違う」「n 行を飛ばしました」だけにする。2行を表に足す | #56 | merged |
| product-model/ | scenarios/refresh-from-a-backlog-csv.md の「最後に取った時刻」 | 製品モデルは「CSV ファイルの更新時刻」と書いてあり、FR-004 と合っている。変更なし | #56 | merged |
| docs/外部API.md、docs/データ構造.md | Backlog の CSV の行を飛ばす条件、`updatedAt` | docs/外部API.md は「`開始日`、`期限日`、`更新日` が、空でなく、決まった形でもない」を飛ばす行とし、「空の日付は `null` にする」と書く。つまり空の `更新日` は飛ばさない側に読める。一方 docs/データ構造.md の `updatedAt` は `string` で null がなく、重複の新旧も `updatedAt` で決める。docs の中の食い違いなので、空の `更新日` を飛ばすのか(`updatedAt` は string のまま)、null にして重複の新旧を別に決めるのかを、`design/<中身>` の設計 PR で決める。spec の FR-010 は、飛ばす案で書いてある | #57 | proposed |
| product-model/README.md | `npx pdd-toolkit lint` と pdd-verify の記述 | PR #55 でツールとスキルが外れたのに、人が管理するこの文書に記述が残っている。消す(人の承認のあと、設計 PR で) | - | 対象外(PR #55 の続きで、この機能の範囲ではない) |
| product-model/ | scenarios/refresh-from-a-backlog-csv.md | データ行0件、全行が飛ばす行、10 MB、10,000 行、場所の決めが書かれていない。docs が決めているので必須ではない。足すなら人が承認する | - | 見送り(docs で足りる) |
| constitution | None | 変更なし | - | - |

## Project Structure

### Documentation (this feature)

```text
specs/009-backlog-csv-source/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── csv-source.md
└── tasks.md             # /speckit.tasks が作る(この計画では作らない)
```

### Source Code (repository root)

```text
src/
├── core/
│   ├── backlog-csv.ts   # 新規。文字の形の判定、行から課題への変換、飛ばす行の判定、重複の統合(純粋)
│   ├── errors.ts        # SourceErrorKind に csvUnreadable、csvShape を足し、文を作る
│   └── usage-line.ts    # CSV 用の行「CSV を読みました(n 件)」を足す
├── adapters/
│   ├── backlog-csv.ts   # 新規。lstat、10 MB で打ち切る読み込み、更新時刻。FetchResult を返す
│   └── index.ts         # source.csv があれば fetchCsv を選ぶ(PR/MR の状態、コメントのまとめ読みは呼ばない)
├── config/
│   └── settings.ts      # csv の検査と場所の解決(ResolvedSource.csv)。形の違いは issues に載せる
└── extension/
    ├── refresh.ts       # source.csv があれば、トークンの確認と送り先の確認を飛ばす
    └── refetch.ts       # 同じ。続きの位置を持たない

package.json             # csv-parse を dependencies に足し、csv の設定の項目(contributes.configuration)を足す

test/
├── unit/、property/     # backlog-csv(変換、文字の形、行の境界)、settings(場所)、errors、usage-line
├── fixtures/csv/        # 作り物の値だけの CSV(UTF-8 BOM あり・なし、Shift_JIS、LF、CRLF)
└── e2e/refresh-project-tasks/refresh-from-a-backlog-csv.test.ts
```

**Structure Decision**: 既存の1パッケージの構成のまま。純粋な部品は `src/core/` に1つ、ファイルを読む部品は `src/adapters/` に1つだけ足す。
通信の層には手を入れない。

## Complexity Tracking

違反なし。
