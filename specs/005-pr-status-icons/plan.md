# Implementation Plan: サービス・種類のアイコンと PR/MR の状態の札(pr-status-icons)

**Branch**: `005-pr-status-icons` | **Date**: 2026-12-24 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/005-pr-status-icons/spec.md`

## Summary

一覧とガントの左の名前の列に、サービスと種類のアイコンを付け、開いている PR/MR に札(下書き、承認、CI、競合、不明)を付ける。
更新と全部取り直しのたびに、開いている PR/MR の状態を、取得元ごとに GraphQL でまとめて読み直す。一覧では、札で絞り込み、
札の順に並べ替える。作り方は [docs/](../../docs/README.md) が決めているので、この計画は差分だけを書く。

- 札の決め方と並びの順位は `src/core/` の純粋な関数に1か所だけ置く。絞り込み、並び、数え、描画が同じ関数を使う
- 状態の読み取りは `src/adapters/` に足す。課題の取得とは別の関数にし、失敗しても課題の取得を壊さない
- 控えの版 4 と `Task.review` は、004 の取り込みで済み(`src/core/types.ts`、`src/storage/cache.ts`)。この機能は版を上げない。
  足りないのは、状態の読み取り、統合での置き換え、`review` の受け渡し、Webview へ送る取得元ごとの状態の `reviewFailed`(その回の更新の結果だけで、控えは読み書きしない。設計 PR #41)
- アイコンは `media/icons/` に同梱済み(GitHub の明るい版と暗い版、GitLab、課題、PR)。Backlog はロゴを使わず文字の「Backlog」(設計 PR #38)。
  外から読み込まない([docs/セキュリティ.md](../../docs/セキュリティ.md#webview))
- 調べたこと: [research.md](research.md)、型と関数: [data-model.md](data-model.md)、
  画面の部品の約束: [contracts/pr-status-ui.md](contracts/pr-status-ui.md)、確かめ方: [quickstart.md](quickstart.md)

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26([docs/技術スタック.md](../../docs/技術スタック.md))

**Primary Dependencies**: 実行時の追加依存なし。アイコンは SVG のファイルを同梱する(依存にしない。PNG は使わない)

**Storage**: `cache.json`(版 4。済み)。札と絞り込み、並びの状態は保存しない

**Testing**: Vitest(ユニット、jsdom の描画)、fast-check(札、順位、絞り込み、コントラスト比)、MSW(GraphQL の差し替え)、
ExTester(E2E)。StrykerJS の範囲に `src/core/tags.ts` と状態の写しを入れる

**Target Platform**: VS Code 1.100 以上。001 と同じ

**Project Type**: VS Code 拡張機能(既存の1パッケージ)

**Performance Goals**: 001 と同じ。絞り込みと並びは Webview の中の計算だけで、通信しない。数値の閾値は設けない

**Constraints**: 読み取りだけ。呼び先は課題の取得と同じホスト。状態のページは取得元ごとに 20 まで(Projects は `items` に含める)。
画面の文字は `textContent`。製品のコードにテスト用の分岐を入れない。004-pr-branches(PR #37)と設計 PR #38 は main に入り、
このブランチに取り込み済み。控えの版は 4 で、`Task.review` もある

**Scale/Scope**: 1取得元 2,000 件規模。要件 FR-001〜FR-021、シナリオ3つ

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | 状態の取得も同じトークンと同じホストだけ。エラー文はサービス名、取得元、種別だけ(GraphQL の `errors` の文面は使わない)。画面は `textContent`、札の文字は決まった値から作る(FR-012、FR-014、FR-017) |
| II 読み取り専用 | 合格 | GraphQL の `query` だけ。`mutation` を書かない。README に足す権限は fine-grained の読み取りだけ(FR-014) |
| III 更新を押したときだけ | 合格 | 状態の取得は更新と全部取り直しだけ。画面を開く、絞る、並べるでは通信しない。ページは20まで、課題とは別に数える(FR-009、FR-011、FR-013、FR-021) |
| IV テスト | 合格 | 札、順位、絞り込み、写し、`reviewFailed` の検査はユニットとプロパティ。シナリオ3つに E2E 3つ([quickstart.md](quickstart.md))。テスト用の分岐なし |
| V 品質ゲート | 合格 | 13の検査をそのまま通す。`pdd-verify` は実装後、PR の前 |
| VI シンプルさ | 合格 | 依存0、サーバーなし、札は保存せず毎回計算する。札を押す操作は作らない(Q5) |
| 技術スタックの制約 | 合格 | 変更なし |

設計後の再判定(2026-12-24): 合格。[data-model.md](data-model.md) の保存する項目は `Task.review` だけで、トークンも URL も持たない。
[contracts/pr-status-ui.md](contracts/pr-status-ui.md) に新しい `postMessage` の種類はない。違反はないので Complexity Tracking は空。

## Design Feedback

*GATE: Every row must have a design PR before /speckit.tasks, and be merged before this feature's PR is merged.
Write "None" in a row when nothing changes.*

spec.md の Design Feedback は「不要」だった。plan で、spec.md が決めたのに docs/ に書いていない6点が出た。
決めた中身は spec.md の FR にあり、docs/ へ移す文面は設計の PR で書く。

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/ | 外部API.md「開いているプルリクエストとマージリクエストの状態」 | GraphQL は HTTP 200 でも本文の `errors` に失敗を入れる。`errors` があれば失敗として扱い、読めなかったものは `review` を `null` にする。Projects の URL の取得元は状態のページを別に数えず、`items` のページの上限に従う(FR-011、FR-012) | #35 | merged |
| docs/ | 全体構成.md「更新」と「エラーの扱い」 | 状態の取得だけが失敗したか上限で読めなくても、課題の取得が成功なら `fetchedAt` は進める。進めないのは課題のページの上限に届いたときだけ。エラーの文は `errors` の文面を使わない(FR-012) | #35 | merged |
| docs/ | 画面構成.md「Webview とのやり取り」と「課題の画面」のエラー | `state` の取得元ごとの項目に、状態の取得の失敗を足す。エラー行の文は「{取得元の名前}: 一部の PR と MR の状態を読めていません(「不明」と出ています)。もう一度更新を押してください」とし、課題のエラー、コメントの行と混ぜない(FR-012) | #35 | merged |
| docs/ | 画面構成.md「課題の画面」の札 | 色の数値を決める。塗りの札の文字と塗りの色は 4.5:1 以上、アイコンと背景は 3:1 以上(明るいテーマと暗いテーマの両方)。「不明」は塗らない(FR-003、FR-008) | #35 | merged |
| docs/ | 品質.md「プロパティベーステストで確かめる決まり」 | 札の決め方(札の順の並びが順位どおり、絞り込みが OR で課題とマージ済みを含まない、札の数が見えている行と合う、読めなかったものは「不明」1つだけ)、写し(GitHub と GitLab で同じ承認)、コントラスト比の計算の決まりを足す(FR-005、FR-010、FR-019、FR-020、SC-007、SC-008) | #35 | merged |
| docs/ | 画面構成.md「課題の画面」の札の絞り込み | 札の数は、サービスの印で見えているタスクだけを数え、札の選択では変えない。札が行の幅に収まらないときは折り返す(FR-019、Edge Cases) | #35 | merged |
| docs/ | 品質.md「プロパティベーステストで確かめる決まり」の札の順の並び | 同じ順位で期限も同じときは `id` の昇順とする(今は「同じ順位の中は期限の順」まで。FR-020、T005、T032) | #36 | merged |
| docs/ | 画面構成.md「Webview とのやり取り」 | 状態の取得の失敗を持つ項目の名前(`SourceStatus.reviewFailed`、真偽値)を書く。Webview へ送る取得元ごとの状態だけで、控え(`cache.json`、データ構造.md「控え」)には入れない。今の docs は「状態の取得の失敗」とだけ書き、項目名がない(FR-012) | #41 | merged |
| docs/ | 全体構成.md「エラーの扱い」と画面構成.md「課題の画面」の札 | 取得元ごと取れなかったときも、開いている PR と MR の札を「不明」にする。ガントの枝の行の札は札の順の上から2つまでにし、残りは「+n」、全部はツールチップと aria-label で出す(pdd-verify の指摘、利用者が推奨を採用) | #43 | proposed |
| product-model/ | - | None | - | - |
| constitution | - | None | - | - |

## Project Structure

### Documentation (this feature)

```text
specs/005-pr-status-icons/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── pr-status-ui.md
├── checklists/
└── tasks.md             # /speckit.tasks が作る(この計画では作らない)
```

### Source Code (repository root)

001〜004 の構成のまま。変えるところだけ。

```text
src/
├── core/         # tags.ts(新: 札の決め方、順位、絞り込み、数え)、types.ts(review は済み)、
│                 #   merge.ts(review の引き継ぎは済み。読めたものの置き換えを足す)、sort.ts(札の順)、
│                 #   messages.ts(TaskView に review、SourceStatus に reviewFailed)、contrast.ts(新: コントラスト比)
├── adapters/     # review-github.ts(新: リポジトリの pullRequests)、review-gitlab.ts(新: mergeRequests)、
│                 #   github-projects.ts(PullRequest に項目を足す)、index.ts(課題のあとに状態を読む)
├── storage/      # cache.ts(version 4 と review の検査は済み。reviewFailed は読み書きしない。版が違う控えを捨てたときの通知の文を返す関数だけ足す)
├── extension/    # refresh.ts、refetch.ts(状態を読む。失敗しても課題を残す)。panel.ts の CSP img-src は済み
└── webview/      # render.ts(札、絞り込みの帯、並びの選択を足す。アイコンは枝の行にあり、一覧とガントの課題の行へ広げる)、
                  #   main.ts(絞り込みと並びの状態)、index.html(札の CSS)
media/icons/      # 済み(github-light/dark、gitlab、issues、git-pull-request)。足りない「不明」の印と NOTICE.md を足す
test/
├── unit/  property/  e2e/switch-task-view/{see-pull-request-states-at-a-glance,filter-and-sort-by-pull-request-states}.test.ts
│                     e2e/refresh-project-tasks/refresh-pull-request-states.test.ts  fake-api/(GraphQL を足す)
```

**Structure Decision**: 1つのパッケージのまま。新しい実行時の依存は足さない。`core` に札の関数を1か所置き、
`webview` と `extension` は同じ関数を呼ぶ。

## Complexity Tracking

違反なし。
