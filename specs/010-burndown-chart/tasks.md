# Tasks: バーンダウンチャート(burndown-chart)

**Input**: [plan.md](plan.md)、[spec.md](spec.md)、[data-model.md](data-model.md)、[research.md](research.md)、
[contracts/burndown.md](contracts/burndown.md)、[quickstart.md](quickstart.md)

**Tests**: テストを作る。constitution の原則 IV と [docs/品質.md](../../docs/品質.md) が求める。計算、完了日のそろえ方、控えの形はユニットとプロパティ。
シナリオ `switch-task-view/see-burndown-chart` は E2E を1つ。取得系の2シナリオには完了日の確認を足す。
スクリプトや文書の中身を読むテストは作らない。

**Organization**: ユーザーストーリーごとに分ける。型と決まりの正本は [docs/](../../docs/README.md)。ここでは繰り返さない。

**Gate**: 設計 PR #60 と #62 はマージ済み。plan.md の Design Feedback の全行(2行目と3行目の `docs/画面構成.md`、`docs/品質.md` を含む)は merged。
実装中に `docs/` と constitution は書き換えない。
食い違いを見つけたら止めて人に聞く。製品のコードに、テストのための分岐は入れない。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別のファイルで、未完了のタスクに依存しないので並行できる
- **[Story]**: US1〜US3(spec.md のユーザーストーリー)

## Phase 1: Setup

- [x] T001 `pnpm install --frozen-lockfile` が終了コード0で通ることを確かめる。実行時の依存は足さない(plan Technical Context)

---

## Phase 2: Foundational(すべてのストーリーの前提)

**⚠ CRITICAL**: このフェーズが終わるまで、ストーリーの作業を始めない。

- [x] T002 `src/core/types.ts` の `Task` に `closedAt: string | null` を、`CacheFile` の版を 5 に上げる(data-model.md「保存するもの」)。
  型の変更で壊れる既存のテストの組み立て(`closedAt: null` の追加)を `test/` の全体で直す。`pnpm run typecheck` が終了コード0になること
- [x] T003 [P] ユニットテスト `test/unit/cache.test.ts` に版 5 を足す。`closedAt` は「文字列で、`toDate` を通って同じ値になるもの」だけ読み、
  欠け、型違い、存在しない日付は `null`、控え全体は捨てない。`kind` が課題でないタスクと、`closed` が false のタスクの `closedAt` は `null` に直す。
  版 4 の控えは空から始め、通知の文は既存の `CACHE_SHAPE_CHANGED` になること。赤を確認する
- [x] T004 `src/storage/cache.ts` を版 5 にし、`closedAt` の検査を足す(T003 を通す。FR-006、SC-006。更新ごとの残りは保存しない)
- [x] T005 [P] ユニットテスト `test/unit/normalize-status.test.ts` に、`normalizeTask` の `closedAt` を確かめる。
  `closed` が true の課題だけ `toDate(raw.closedAt)`、ほかと PR・MR は `null`、有効でない値(`2026-02-30`、空文字、数でない値)も `null`。赤を確認する
- [x] T006 `src/core/normalize.ts` の `RawTask` に `closedAt: string | null | undefined` を足し、
  `normalizeTask` で T005 の決まりどおりにそろえる(FR-006)
- [x] T007 [P] プロパティテスト `test/property/normalize.property.test.ts` に、
  どんな文字列の `closedAt` でも結果は `YYYY-MM-DD` の有効な日付か `null`、
  `closed` が false なら必ず `null` になる性質を足す。T006 のあとに通す
- [x] T008 `src/core/view-state.ts` の `toView` に `closedAt` を足す。
  `TaskView` は `Task` から継ぐので `src/core/messages.ts` の型は変えない。
  `url`、元の担当の表記、`refs`、`commentRefs` を送らない決まりは変えない。`test/unit/view-state.test.ts` に、`closedAt` が `TaskView` に入ることを足す

**Checkpoint**: 型、控え、そろえ方ができた。ストーリーを始められる。

---

## Phase 3: User Story 3 - 完了日を取得元から取る(Priority: P1)

**Goal**: Backlog、GitHub、GitLab の取得で完了日を取り、タスクに持つ(FR-006、SC-006)。

**Independent Test**: 3サービスの偽の API が完了日を返すとき、`closedAt` が日付で入り、完了していない課題と再び開かれた課題は `null` になる。

- [x] T009 [P] [US3] `test/fake-api/server.ts` に、3サービス(GitHub の REST と GraphQL、
  GitLab)の課題の応答へ `closed_at` / `closedAt` を付けられる口を足す。
  Backlog は項目を持たない。呼び出しの数が増えないこと(追加の呼び出しなし)を数えて確かめられるようにする
- [x] T010 [P] [US3] ユニットテスト `test/unit/adapters/github.test.ts`、`github-projects.test.ts`、`gitlab.test.ts`、
  `backlog.test.ts` に完了日を足す(MSW)。
  GitHub は課題で `closed` が true のとき `closed_at`、Projects は GraphQL の `closedAt`、GitLab は `closed_at`。
  Backlog(API と CSV)と PR・MR は `null`。応答にない、有効でない値は `null`。追加の呼び出しは 0。赤を確認する
- [x] T011 [P] [US3] `src/adapters/github.ts` の `RawTask` に `closed_at` を `closedAt` として入れる(課題のみ。T010 を通す。
  docs/外部API.md の写しの表のとおり)
- [x] T012 [P] [US3] `src/adapters/github-projects.ts` の問い合わせの項目に `closedAt` を足し、`RawTask` へ入れる(課題のみ。T010 を通す)
- [x] T013 [P] [US3] `src/adapters/gitlab.ts` の `RawTask` に `closed_at` を `closedAt` として入れる(課題のみ。T010 を通す)
- [x] T014 [P] [US3] `src/adapters/backlog.ts` は、`closedAt` をいつも `null` にする(API と CSV。項目がない。T010 を通す)
- [x] T015 [US3] E2E `test/e2e/refresh-project-tasks/refresh-changed-tasks.test.ts` と
  `test/e2e/refetch-all-tasks/refetch-every-task.test.ts` に、
  更新と全部取り直しのあとで完了日が取り込まれ、完了していない課題と再び開かれた課題は残りに数えられることを確かめる手順を足す
  (`refresh-project-tasks/refresh-changed-tasks`、`refetch-all-tasks/refetch-every-task`。バーンダウンの表示は T026 のあとに通る。
  T009〜T014 に依存)

**Checkpoint**: 完了日が取れる。画面なしでも、US3 のユニットが通る。

---

## Phase 4: User Story 1 - 残りの課題の件数が減る様子を、理想の線と並べて見る(Priority: P1) 🎯 MVP

**Goal**: 日ごとの残りと理想の線を計算して SVG の折れ線で出す(FR-002〜FR-005、FR-007、FR-009〜FR-011)。

**Independent Test**: 開始日、期限、完了日が違う課題を数件持つ案件で、各日の残りが、その日の終わりに完了していない課題の数と一致し、
理想の線が最初の残りから最後の 0 へ引かれる。

- [x] T016 [P] [US1] ユニットテスト `test/unit/burndown.test.ts` を書く。data-model.md の表の全行を確かめる。
  期間の端(開始日なしは最も早い期限が始まり、期限なしは `noDue`、課題0件は `noIssues`、逆の期間は始まりを終わりに合わせて1日、3,660日超は `tooLong`)、
  完了日が期間の前(最初の日の残りから引く)と後(最後の日まで残りに数える)、完了日をみなす課題(`closed` が true で `closedAt` が `null` は `updatedAt` の日。
件数が `assumed`)、
  `updatedAt` が日付に読めないものは残りに数える、PR と MR は数えない、1日だけの期間は `ideal` が 0、`n >= 2` の `ideal` の式、
  今日で `remaining` が `null` になる(最初の日が今日より後なら全部 `null`)。赤を確認する
- [x] T017 [US1] `src/core/burndown.ts` に `computeBurndown(tasks, today)` と型 `BurndownInput`、`BurndownPoint`、
  `BurndownResult` を書く
  (T016 を通す。FR-002〜FR-005、FR-007、FR-009。日付は `YYYY-MM-DD` の文字列と `Date.UTC` の整数日。完了日ごとの表を1回作って累積する(O(N + D))。
  `Date.now()` を呼ばず `today` を受け取る。research R-01〜R-06)
- [x] T018 [P] [US1] プロパティテスト `test/property/burndown.property.test.ts` を書く(`test/helpers/arbitraries.ts` に課題の入力の生成を足す)。
  `0 <= remaining <= total`、完了日をそのまま使う入力で `remaining` は日が進んでも増えない、`n >= 2` で最後の日の `ideal` は 0 で最初の日の `ideal` は
  その日の `remaining`(最初の日が今日以前のとき)、課題以外のタスクを足しても結果は同じ、入力の順番を入れ替えても同じ、点の数は 3,660 以下。T017 のあとに通す
- [x] T019 [P] [US1] ユニットテスト `test/unit/webview-render.test.ts` に、バーンダウンの描画を足す。
  実線と理想の線(破線)の `<polyline>`、凡例の文字「実際の残り」「理想」、`remaining` が `null` のところで実線が止まる、`role="img"` と1文の `aria-label`
  (期間、総件数、今日の残り。実線がないときは理想の線だけ)、`assumed` が 1 以上のときだけ注記「完了日が取れないため、最後に更新された日に完了したとみなした課題: n件」、
  `none` の3つの理由の文(contracts/burndown.md の表のとおり)。日付と注記に `<script>` や `<` を含む文字を入れても `textContent` で入り、
SVG の属性は数値だけ(FR-011)。赤を確認する
- [x] T020 [US1] `src/webview/render.ts` に SVG の描画を足す。横軸は日付、縦軸は 0 から `total`。実線は太く、理想の線は破線、色は VS Code のテーマの変数。
  外から来る文字は入れず、`textContent` と数値の属性だけで作る(T019 を通す。FR-010、FR-011、research R-08。グラフのライブラリは入れない)
- [x] T021 [US1] E2E `test/e2e/switch-task-view/see-burndown-chart.test.ts` を書く
  (テスト名は id `switch-task-view/see-burndown-chart` にそろえる)。
  完了日の違う課題が数件ある案件で「バーンダウン」を選び、実線と理想の線、凡例の2つの文字、みなした件数の注記が出ること。PR と MR は数えない。
  今日で実線が止まる。期限のある課題がない案件は理由の文が出ること。T020 と T022 のあとに通す。偽の API は 127.0.0.1(`test/fake-api/server.ts`)

**Checkpoint**: チャートが計算され、描かれる。

---

## Phase 5: User Story 2 - ガントチャートと一覧と並べて、切り替える(Priority: P1)

**Goal**: 見せ方の切り替えに「バーンダウン」を足し、サービスの印で数え直す。取りに行かない(FR-001、FR-008、SC-005)。

**Independent Test**: 3つの形を順に選び、管理ツールへの通信が 0 回。サービスの印を外すと総件数と線が変わる。

- [x] T022 [US2] `src/webview/render.ts` の見せ方を `"list" | "gantt" | "burndown"` にし、ボタン `view-burndown`(ラベル「バーンダウン」)を足す。
  選ぶと、`applyFilter` を通した課題で `computeBurndown(visible, today)` を呼び、一覧の札の操作とガントのイナズマ線の操作は出さない。
  サービスの印を外すと `render()` が呼び直されて数え直す。メッセージは送らない(contracts/burndown.md。T017 と T020 のあと)
- [x] T023 [US2] パネルを開き直したときの最初の見せ方を、docs の決まり(`docs/機能-見せ方の切り替え.md`: ガントチャートに戻る)に合わせて、
  `src/webview/render.ts` の最初の `mode` を `"gantt"` にする。既存のテストで一覧を前提にしているものを直す
  (質問 Q-A の推奨に従う。`switch-task-view/see-burndown-chart`)。`test/unit/webview-render.test.ts` に、開いた直後はガントであることを足す
- [x] T024 [US2] E2E `test/e2e/switch-task-view/switch-between-gantt-and-list.test.ts` に、3つの見せ方を順に選び、
  外部への通信が 0 回であることを足す。
  `test/e2e/switch-task-view/hide-a-service.test.ts` に、バーンダウンのまま1つのサービスの印を外すと、残りのサービスの課題だけで総件数と線が変わることを足す
  (`switch-task-view/switch-between-gantt-and-list`、`switch-task-view/hide-a-service`。T022 のあと)

**Checkpoint**: 3つの形が切り替わり、印で数え直される。

---

## Phase 6: Polish & Cross-Cutting

- [x] T025 [P] `test/unit/adapters/read-only.test.ts` と `rate-limit-stop.test.ts` が、
  変更後も通ることを確かめる(新しい呼び出しも書き込みもない。憲法 II、III)
- [x] T026 T015 の E2E(取得系の2シナリオ)を、バーンダウンの残りまで確かめる形で通す(T022 のあと)
- [X] T027 品質ゲート13の検査を、[docs/品質.md](../../docs/品質.md#品質ゲート) の順に通す(`format:check`、`lint`、`typecheck`、
  `test:coverage`、`package`、`test:e2e`、
  変異テスト(Stryker の範囲は `src/core/**` で `burndown.ts` も入る)、markdownlint、OSV-Scanner、actionlint、gitleaks など)。合否は終了コードで決める
- [x] T028 [P] [quickstart.md](quickstart.md) の確認の対応表と、SC-001〜SC-007 に抜けがないかを見直す。手動の3項目(本物の GitHub と GitLab、
  Backlog の注記、版 4 の控え)は人の確認待ちとして残す
- [X] T029 実装のあと、PR の前に、spec、plan、tasks とコードと docs の食い違いを `/speckit.analyze` の形で確かめる
  (`pdd-verify` は PR #55 で pdd-toolkit とともに外れたため、これに置き換える)。作業で作った一時ファイルとフォルダを消す

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 → ストーリー。Phase 2 の中は T002 が先、T003〜T008 は T002 のあと(T003 と T005 と T007 は並行できる)
- US3(T009〜T015)は Phase 2 のあと。T011〜T014 は別のファイルなので並行できる
- US1 の計算(T016〜T018)は Phase 2 のあとに始められ、US3 を待たない。T020 は T017 のあと、T021 は T020 と T022 のあと
- US2(T022〜T024)は T017 と T020 のあと。T023 は T022 のあと
- Polish は全部のあと

## Parallel Example

```text
T003, T005, T007 (別のテストファイル、T002 のあと)
T011, T012, T013, T014 (別のアダプター、T010 のあと)
T016, T018, T019 (別のテストファイル)
```

## Implementation Strategy

- MVP は US1 と US2 と、その土台の Phase 2 と US3 の完了日の取得まで(取得がないと過去の線が正しく出ない)。3つのストーリーは同じ P1
- 順番: Phase 2 → US3 → US1 の計算 → US2 の切り替えと描画 → E2E → Polish。各タスクは、赤を確認してから実装する
- 設計 PR #60 と #62 はマージ済み。plan.md の Design Feedback は全行 merged

## Questions(推奨で確定)

- Q-A: パネルを開き直したときの最初の見せ方は、いまのコードでは一覧、docs と spec ではガントチャートで食い違う。どちらに合わせるか? 推奨: docs に合わせてガントチャート(T023)
- Q-B: 設計 PR 未作成の2行の前でも、実装を始めてよいか? 推奨: 始めてよい。2行は設計 PR #62 でマージ済みで解消
