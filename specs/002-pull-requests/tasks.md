# Tasks: プルリクエストとマージリクエスト(pull-requests)

**Input**: [plan.md](plan.md)、[spec.md](spec.md)、[data-model.md](data-model.md)、[research.md](research.md)、
[contracts/](contracts/)、[quickstart.md](quickstart.md)

**Tests**: テストを作る。constitution の原則 IV と [docs/品質.md](../../docs/品質.md) が求める。ビジネスロジックはユニットとプロパティ、
そのほかは E2E だけ。スクリプトや文書の中身を読むテストは作らない。001 の構成への差分だけを書く。

**Organization**: ユーザーストーリーごとに分ける。型と決まりの正本は [docs/](../../docs/README.md)。ここでは繰り返さない。

**Gate**: 設計の PR #17 は plan.md の Design Feedback の全行にある。`list-pull-requests-only` は PR #15 で
product-model/ に入っている(research R-07)。#17 は、下書き、並び順、ガントの件数を足す。機能の PR は #17 のマージ後に出す(T031)。
実装中に product-model/ と docs/ は書き換えない。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別のファイルで、未完了のタスクに依存しないので並行できる
- **[Story]**: US1〜US4(spec.md のユーザーストーリー)

## Phase 1: Setup

- [ ] T001 `git branch --show-current` が `002-pull-requests` であること、`pnpm install --frozen-lockfile` が終了コード0で通ることを確かめる。
  追加の依存はない(plan Technical Context)

---

## Phase 2: Foundational(すべてのストーリーの前提)

**⚠ CRITICAL**: このフェーズが終わるまで、ストーリーの作業を始めない。

- [ ] T002 [P] ユニットテスト `test/unit/normalize-status.test.ts` を書く。FR-005 の表の全行(マージ済み、開いている下書き、開いている、
  閉じた、閉じた下書きは `closed`、GitLab の `locked`)と、既知でない値が「不明」になること、`closed` の判定
  (閉じたものとマージ済みで true)。赤を確認する
- [ ] T003 `src/core/types.ts` の `Task` に `kind`(`issue` | `pull_request` | `merge_request`)を足し、`RefetchProgress` に
  `stream`(`issues` | `merge_requests`)を足す。`src/core/normalize.ts` に FR-005 の状態の写し(`merged`、`draft`、「不明」)を書く
  (T002 を通す。FR-001、FR-005。型は [docs/データ構造.md](../../docs/データ構造.md#共通のタスクtask) のとおり)
- [ ] T004 [P] ユニットテスト `test/unit/cache.test.ts` に、`version` が 2 でない控え、`kind` が3つの値以外の控え、`stream` が2つの語以外、
  `next` のページ番号が 1〜20 の整数以外の控えは使わず空から始めるケースを足す。トークンと URL を持たないことも確かめる。赤を確認する
- [ ] T005 `src/storage/cache.ts` の版を 2 にし、`kind` と `stream` と `next` の検査を足す(T004 を通す。
  FR-001、FR-006、FR-011。[contracts/cache-file.md](contracts/cache-file.md))
- [ ] T006 [P] プロパティテスト `test/property/sort.property.test.ts` に、3種類を混ぜても、完了、閉じた、マージ済みが期限の有無にかかわらず
  未完了より後ろに並ぶ性質を足す。赤を確認する
- [ ] T007 `src/core/sort.ts` を、`merged` と `closed` を完了として後ろに置くように直す(T006 を通す。FR-009)
- [ ] T008 [P] `test/fake-api/server.ts` に、GitHub の `pull_request` 付きの課題、GitLab のマージリクエスト、GitHub Projects の
  `PullRequest` と `DraftIssue`、マージ済み、閉じた、下書き、閉じた下書き、期限つきのマイルストーンを足す。127.0.0.1 だけで立てる

**Checkpoint**: 型、状態の写し、控え、並びが通る。ストーリーに進める。

---

## Phase 3: User Story 1 - 一覧で見る(Priority: P1) 🎯 MVP

**Goal**: 更新で PR と MR を取り、課題と混ぜて、種類と状態を文字で一覧に出す。

**Independent Test**: 3種類を返す偽の API で更新し、一覧に3種類が混ざり、「課題」「PR」「MR」と状態が出る。

- [ ] T009 [P] [US1] ユニットテスト `test/unit/adapters/github.test.ts` に、`pull_request` の項目があるものを PR にし、マージ済みと下書きと
  閉じた下書きを FR-005 のとおりに写し、`start` と `due` が `null` になること、呼び出しが増えないことを足す。赤を確認する
- [ ] T010 [US1] `src/adapters/github.ts` で、課題の API の `pull_request` を見て `kind` と状態を決める。`start` と `due` は
  `null`、呼び出しは増やさない(T009 を通す。FR-002、FR-003、FR-007)
- [ ] T011 [P] [US1] ユニットテスト `test/unit/adapters/github-projects.test.ts` に、`PullRequest` を出し、`DraftIssue` を除き、
  `OPEN`、`CLOSED`、`MERGED`、`isDraft` を FR-005 の表のとおりに写し、リポジトリの取得元と同じ値になることを足す。赤を確認する
- [ ] T012 [US1] `src/adapters/github-projects.ts` に PR の取得と状態の写しを足す(T011 を通す。FR-004)
- [ ] T013 [P] [US1] ユニットテスト `test/unit/adapters/gitlab.test.ts` に、課題を取り終えてからマージリクエストを取ること、下書きは API の
  項目だけで判定すること(題名の「Draft:」は見ない)、`merged` と `locked` の写し、`start` と `due` が `null` になることを足す。赤を確認する
- [ ] T014 [US1] `src/adapters/gitlab.ts` に、課題のあとのマージリクエストの取得を足す。マージリクエストの取得が失敗したときは
  取得元の失敗にする(T013 を通す。FR-002、FR-003、FR-006、FR-014)
- [ ] T015 [P] [US1] ユニットテスト `test/unit/merge.test.ts` に、同じ PR が2つの取得元から来たとき1つにまとめ、取得元は `updatedAt`
  が新しい方になることを足す。赤を確認する
- [ ] T016 [US1] `src/core/merge.ts` を、`kind` を含めてまとめるように直す(T015 を通す。FR-004、FR-013)
- [ ] T017 [P] [US1] ユニットテスト `test/unit/webview-render.test.ts` に、種類の列に「課題」「PR」「MR」が文字で出ること、`merged` が
  「マージ済み」で出ること、未知の状態が「不明」になること、題名、状態、種類、取得元の名前を `textContent` で入れることを足す。赤を確認する
- [ ] T018 [US1] `src/webview/render.ts` に、一覧の種類の列と状態の文字を足す。種類の絞り込みは付けない(T017 を通す。
  FR-008、FR-012。[contracts/webview-messages.md](contracts/webview-messages.md))
- [ ] T019 [US1] `src/core/messages.ts` の `state` のタスクに `kind` を足す。`url` は入れない(FR-001、FR-013)
- [ ] T020 [US1] E2E `test/e2e/switch-task-view/list-pull-requests-only.test.ts` に、3種類が混ざって並び、種類と状態が出て、マージ済みと
  閉じたものが後ろに並ぶ場合を書く。赤を確認してから T010〜T019 で通す。名前はシナリオの id にそろえてある
- [ ] T021 [P] [US1] E2E `test/e2e/open-original-task/open-a-task-in-its-service.test.ts` に、PR の題名から、取得元のホストが合うときだけ
  元のページを開くケースを足す(FR-013)

**Checkpoint**: US1 だけで、課題と PR と MR を一覧で見られる。

---

## Phase 4: User Story 2 - ガントには課題だけを出す(Priority: P1)

**Goal**: ガントに PR と MR を出さず、数の案内を出す。

**Independent Test**: マイルストーンの期限がある PR でもガントに出ず、案内の n が一覧の件数と合う。

- [ ] T022 [P] [US2] プロパティテスト `test/property/gantt.property.test.ts` に、どんな入力でもガントに `kind` が課題以外が出ないことと、
  案内の n が、見せているサービスの PR と MR(マージ済みと閉じたものを含む)の数に一致することを足す。赤を確認する
- [ ] T023 [US2] `src/core/gantt.ts` と `src/core/view-state.ts` に、課題だけを棒にし、サービスの印を反映した PR と MR の数 n を出す
  処理を足す(T022 を通す。FR-010)
- [ ] T024 [US2] `src/webview/render.ts` に、ガントの上の「PR と MR は一覧に出ています(n件)」を足す。0件のときは出さない(FR-010)
- [ ] T025 [P] [US2] E2E `test/e2e/switch-task-view/hide-a-service.test.ts` と
  `test/e2e/switch-task-view/switch-between-gantt-and-list.test.ts` に、GitHub の印を外したときの n と、PR も MR もないとき案内が出ないケースを
  足す。表示の切り替え中の外部への通信が0回のままであることも確かめる(SC-008)

**Checkpoint**: US1 と US2 が、それぞれ単独で確かめられる。

---

## Phase 5: User Story 3 - 全部取り直し(Priority: P2)

**Goal**: 全部取り直しでも PR と MR を取り、GitLab の続きがどちらの途中かを覚える。

**Independent Test**: 課題を取り終えたところで上限に届く GitLab で2回取り直し、2回目がマージリクエストの途中から続く。

- [ ] T026 [P] [US3] ユニットテスト `test/unit/refetch.test.ts` に、ページの上限を課題とマージリクエストの合計で数えること、続きに `stream` と
  `next` を保存すること、2回目が同じタスクを取り直さずに続くこと、失敗した回は保存済みのタスクと続きを前回のまま残すこと、
  最後まで取れたときだけ元で消えたものを外すことを足す。赤を確認する
- [ ] T027 [US3] `src/extension/refetch.ts` と `src/adapters/gitlab.ts` に、`stream` を覚えて続ける処理を足す(T026 を通す。FR-006、FR-014)
- [ ] T028 [P] [US3] E2E `test/e2e/refetch-all-tasks/refetch-every-task.test.ts`、`refetch-in-several-rounds.test.ts`、
  `keep-tasks-when-a-refetch-fails.test.ts` に、元で消えたマージリクエストが消えること、2回目が途中から続くこと、失敗しても PR と MR が
  前回のまま残ることを足す

---

## Phase 6: User Story 4 - 前の版の控えから移る(Priority: P3)

**Goal**: 版 1 の控えを使わず、案件を「まだ一度も更新していない」状態にする。

**Independent Test**: 版 1 の控えで起動し、画面が壊れず、その状態になる。

- [ ] T029 [P] [US4] E2E `test/e2e/view-project-tasks/view-a-project-never-refreshed.test.ts` に、版 1 の控えを置いて起動し、
  使われる控えの内容が0件で
  「まだ一度も更新していない」状態になるケースを足す(FR-011、SC-006)。T005 の実装で通る

---

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T030 [P] `src/adapters/` の読み取り専用のテスト `test/unit/adapters/read-only.test.ts` に、PR と MR の取得が GET と query
  だけであることを足す(FR-012)。トークンと URL を出さないことも確かめる
- [ ] T031 機能の PR を出す前に、設計の PR #17 のマージを `gh pr view 17` で確かめ、main を取り込む。
  未マージなら止めて人に聞く(research R-07)
- [ ] T032 docs/品質.md の品質ゲートを順に動かす
  (`pnpm run format:check && pnpm run lint && pnpm run typecheck`、`pnpm run test:coverage`、
  `pnpm run package`、`pnpm run test:e2e`)。合否は終了コードで決める。[quickstart.md](quickstart.md) の対応表のシナリオがすべて
  通ることを確かめる
- [ ] T033 `markdownlint-cli2` を `specs/002-pull-requests/` に通す。`product-model/` を変えていないので `pdd-kit lint` は不要
- [ ] T034 PR を出す前に `pdd-verify` で製品モデルと実装を突き合わせる(AGENTS.md)。食い違いは止めて人に聞く

---

## Dependencies & Execution Order

- Setup(T001)→ Foundational(T002〜T008)→ ストーリー。T003 は T002、T005 は T004、T007 は T006 のあと。
- US1(P1)が MVP。US2 は T018 の描画と T019 の `state` に依存する。US3 は T014 の GitLab に依存する。US4 は T005 だけで足りる。
- Polish は、すべてのストーリーのあと。T031(機能の PR を出す前)は #17 のマージが条件。
- 各ストーリーは、テストを書いて赤を確認してから実装する。

### Parallel Opportunities

- T002、T004、T006、T008(別のファイル)。
- US1 の T009、T011、T013、T015、T017(別のアダプターと別のテスト)。T010、T012、T014 も別のファイルなので、並行できる。
- US2 と US3 は、US1 のあとなら別のファイルなので並行できる。

## Implementation Strategy

1. MVP: Setup、Foundational、US1 まで。一覧で PR と MR を見られる状態で止めて確かめる。
2. US2(ガントの案内)、US3(全部取り直し)、US4(版 1 の控え)を足す。
3. Polish で、品質ゲートと `pdd-verify` を通す。
