# Implementation Plan: 課題の下の枝(pr-branches)

**Branch**: `004-pr-branches` | **Date**: 2026-12-24 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/004-pr-branches/spec.md`

## Summary

課題の下に、つながったプルリクエストとマージリクエストを枝で出す。作りは3つに分ける。

1. 参照の取り出し(`core`)。取得するとき、題名と本文から `refs` を作る。通信は増えない。
2. コメントの取得(`adapters`)。更新のたびに、取得元ごとにまとめて読み、参照だけを取り出して文は捨てる。続きの位置は控えに置く。
3. つながりと枝の表示(`core`、`webview`)。つながりは画面に出すとき、控えから作る。控えには入れない。

- 製品の決まり: [see-pull-requests-under-their-tasks](../../product-model/capabilities/switch-task-view/scenarios/see-pull-requests-under-their-tasks.md)、
  [read-comments-in-batches](../../product-model/capabilities/refresh-project-tasks/scenarios/read-comments-in-batches.md)
- 作りの決まり: [docs/データ構造.md](../../docs/データ構造.md#タスクのつながり)、
  [docs/外部API.md](../../docs/外部API.md#本文とコメントつながりを見つけるため)、
  [docs/画面構成.md](../../docs/画面構成.md#課題の画面)、[docs/セキュリティ.md](../../docs/セキュリティ.md#本文とコメント)、
  [docs/品質.md](../../docs/品質.md)
- 調べたこと: [research.md](research.md)
- 型と検査: [data-model.md](data-model.md)
- 約束: [contracts/cache-file.md](contracts/cache-file.md)、[contracts/comment-fetch.md](contracts/comment-fetch.md)、
  [contracts/branch-ui.md](contracts/branch-ui.md)
- 確かめ方: [quickstart.md](quickstart.md)

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26([docs/技術スタック.md](../../docs/技術スタック.md))

**Primary Dependencies**: 追加なし。実行時の依存は0のまま

**Storage**: 控え(`cache.json`)を版 4 にする
(`docs/データ構造.md`: 版 3 が参照、版 4 が `review`)。`Task` に `refs`、`commentRefs`、`review`(常に `null`)、
`SourceCache` に `commentsSince` を足す

**Testing**: Vitest(ユニット、jsdom の描画)、MSW(コメントの API)、fast-check(参照、つながり、コメントの続き)、
ExTester(E2E)。StrykerJS の範囲に `src/core/refs.ts`、`src/core/links.ts`、`src/core/branches.ts` を入れる

**Target Platform**: VS Code 1.100 以上。001〜003 と同じ

**Project Type**: VS Code 拡張機能(既存の1パッケージ)

**Performance Goals**: コメントを読む呼び出しは、取得元ごとに1回の取得で20ページまで(SC-003)。つながりの計算は
タスク数に比例する(参照の索引を作ってから引く)。数値の閾値は設けない

**Constraints**: 通信先は設定の取得元のホストだけ。リダイレクトはたどらない。コメントの文は控え、画面、ログ、エラーの文に
入れない。製品のコードにテスト用の分岐を入れない

**Scale/Scope**: 1案件 2,000 件規模の描画で体感の遅れがないこと。要件 FR-001〜FR-017、シナリオ2つ

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | コメントの取得も `requestJson` を通し、通信先の検査とエラーの種類化を共有する。コメントの文は参照を取り出したらアダプターの中で捨てる。枝の文字は `textContent` |
| II 読み取り専用 | 合格 | 足す呼び出しは GET と、GitLab の GraphQL の問い合わせ(`query` だけ)。`check:read-only` を通す |
| III 更新を押したときだけ | 合格 | コメントは更新と全部取り直しの中でだけ読む。つながりと枝は控えから作り、API を呼ばない(FR-017)。ページ数に上限を付ける(20) |
| IV テスト | 合格 | 参照、つながり、コメントの続きにユニットとプロパティ。シナリオ2つに E2E を対応させる([quickstart.md](quickstart.md))。テスト用の分岐なし |
| V 品質ゲート | 合格 | 既存の13の検査をそのまま通す。`pdd-verify` は実装後、PR の前 |
| VI シンプルさ | 合格 | 依存0、サーバーなし。つながりは保存せず、画面に出すときに作る |
| 技術スタックの制約 | 合格 | 言語、ビルド、テストは変えない |

設計後の再判定(2026-12-24): 合格。[contracts/comment-fetch.md](contracts/comment-fetch.md) の呼び先は、課題の取得と同じホストだけで、
新しいトークンも依存も足さないことを確かめた。違反はないので Complexity Tracking は空。

## Design Feedback

*GATE: Every row must have a design PR before /speckit.tasks, and be merged before this feature's PR is merged.*

spec.md の「Design Feedback」の3行(設計の PR #32)に、plan で出た2行を足す。3行の中身は spec.md が正で、ここには重ねて書かない。
4行目から6行目は、設計の PR #33 にある。

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/ | データ構造.md「控えの統合」 | spec.md の1行目: 全部取り直しの1回目のコメントの取得が失敗したときは、前の値のままにする | #32 | merged |
| docs/ | 画面構成.md | spec.md の2行目: コメントの上限に届いたときの案内の場所と文言(取得元ごとの1行、エラーの欄とは別) | #32 | merged |
| docs/ | 画面構成.md「課題の画面」 | spec.md の3行目: 同じ課題の下の枝を `id` の昇順に並べる(Q4) | #32 | merged |
| docs/ | 画面構成.md「Webview とのやり取り」 | `state` に、つながりの組(課題の `id`、枝の `id`、強さ)と、取得元ごとのコメントの状態(途中、失敗)を足す。Webview はサービスの印で絞るので、つながりは絞る前の全部を送る。参照(`refs`)は送らない | #33 | merged |
| docs/ | 外部API.md「本文とコメント」の GitLab | 課題とマージリクエストの2系列で上限に届いたとき、続きの位置は止まった側の最後の `updatedAt`(両方なら古い方)にする。1回の問い合わせの件数と、1件あたりの `notes` の読む上限を決める(複雑度の上限を超えないため。実測で決める) | #33 | merged |
| docs/ | データ構造.md「控え」 | 旧い版の控えを捨てて空から始めたとき、利用者に全部取り直しを促す案内を出すか、出すなら場所と文言を決める(checklists/pr-branches.md CHK007) | #33 | merged |
| product-model/ | - | None | - | - |
| constitution | - | None | - | - |

## Project Structure

### Documentation (this feature)

```text
specs/004-pr-branches/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── cache-file.md
│   ├── comment-fetch.md
│   └── branch-ui.md
├── checklists/
└── tasks.md             # /speckit.tasks が作る
```

### Source Code (repository root)

```text
src/
├── core/
│   ├── types.ts             # Task に refs、commentRefs。SourceCache に commentsSince。CacheFile の version を 4 に。review は null
│   ├── refs.ts              # 新規: extractRefs(text, own)。参照の取り出し(FR-001、FR-002)
│   ├── links.ts             # 新規: buildLinks(tasks)。つながりと強さ(FR-010、FR-011)
│   ├── branches.ts          # 新規: 枝の行と「ほかの PR と MR」の件数を、絞り込みと一緒に決める(FR-012〜FR-015)
│   ├── merge.ts             # commentRefs を引き継ぐ。コメントの参照を足す関数(FR-003、FR-005)
│   └── messages.ts          # state に links と、取得元ごとのコメントの状態
├── adapters/
│   ├── backlog.ts           # refs の取り出し。コメント(活動)の取得
│   ├── github.ts            # refs の取り出し。コメントの取得
│   ├── github-projects.ts   # refs の取り出しだけ(コメントは取らない)
│   ├── gitlab.ts            # refs の取り出し(ブランチ名も)。コメントの取得(GraphQL)
│   ├── comments.ts          # 新規: コメントの取得の入口と共通の型(取得元の種類で振り分ける)
│   └── types.ts             # CommentResult
├── storage/cache.ts         # 版 4。refs、commentRefs、commentsSince の検査。review は null か欠けなら null
├── extension/
│   ├── refresh.ts           # 課題のあとにコメントを読む。失敗しても課題は残す
│   └── refetch.ts           # 1回目は空に戻して読み直し(失敗なら前のまま)。2回目以降は続きから
└── webview/
    ├── icons.ts             # 新規: サービスと種類のアイコンの部品(枝の行に使う。課題の行とリストへの適用は 005)。画像は media/icons/ に同梱する
    └── render.ts            # 枝の行、「コメントで言及」、案内の1行、コメントの状態の1行

test/
├── unit/                    # refs、links、branches、コメントの各アダプター、cache、refresh、refetch、render
├── property/                # refs、links、comment-chunks の3つ
└── e2e/
    ├── switch-task-view/see-pull-requests-under-their-tasks.test.ts
    └── refresh-project-tasks/read-comments-in-batches.test.ts
```

**Structure Decision**: 既存の層に足す。`core` に参照とつながりと枝の3つの純粋な関数、`adapters` にコメントの取得を足す。
`extension` は流れをつなぐだけで、新しいコマンドは足さない。

## Complexity Tracking

違反がないので空。
