# Tasks: MVP 課題ボード(mvp-task-board)

**Input**: [plan.md](plan.md)、[spec.md](spec.md)、[data-model.md](data-model.md)、[research.md](research.md)、
[contracts/](contracts/)、[quickstart.md](quickstart.md)

**Tests**: テストを作る。constitution の原則 IV と [docs/品質.md](../../docs/品質.md) が求める。E2E の名前はシナリオの id にそろえる。
スクリプトや文書の中身を読むテストは作らない。

**Organization**: ユーザーストーリーごとに分ける。型と決まりの正本は [docs/](../../docs/README.md)。ここでは繰り返さない。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別のファイルで、未完了のタスクに依存しないので並行できる
- **[Story]**: US1〜US5(spec.md のユーザーストーリー)

## Phase 1: Setup

- [X] T001 `package.json`、`pnpm-workspace.yaml`、`.tool-versions`、`tsconfig.json` を作る。版は
  [docs/技術スタック.md](../../docs/技術スタック.md) の表のとおり固定し、`packageManager` と `engines.vscode ^1.100.0` を書く。実行時の依存は0
- [X] T002 [P] `eslint.config.js`(typescript-eslint `strictTypeChecked`)、`.prettierrc`、
  `vitest.config.ts`(カバレッジのしきい値は docs/品質.md の表)、`stryker.config.json`(`break: 75`)を作る
- [X] T003 [P] esbuild のビルド(拡張機能側 `dist/extension.js` と Webview 側 `dist/webview.js`)と、`.vsix` を作る `package` スクリプトを
  `package.json` に書く
- [X] T004 [P] `.github/workflows/quality.yml` に、docs/品質.md の品質ゲート13の検査を順に置く。actionlint で検査する
- [X] T005 [P] `.github/workflows/security-weekly.yml` に、週1回の OSV-Scanner と
  CodeQL(`security-extended`)と全部のミューテーションテストを置く。`osv-scanner.toml` を作る
- [X] T006 [P] `.gitignore` と、E2E 用の `test/e2e/` の ExTester 設定(`.mocharc`、起動スクリプト)を作る。Pdd-kit のスキルを Kiro から読めるか確かめ、
  読めなければ `.kiro/skills/` に写す([docs/品質.md](../../docs/品質.md#pdd-kit-のスキルの置き場所))

---

## Phase 2: Foundational(すべてのストーリーの前提)

**⚠ CRITICAL**: このフェーズが終わるまで、ストーリーの作業を始めない。

- [X] T007 [P] `src/core/types.ts` に `Task`、`SourceCache`、`RefetchProgress`、`CacheFile`、`Service` を
  [docs/データ構造.md](../../docs/データ構造.md) の型どおりに書く。`Task.start`・`due` は `YYYY-MM-DD` か `null`、`Task.url` は `https://`
  で始まるもの
- [X] T008 [P] `src/core/errors.ts` に `SourceError { kind, sourceLabel, status? }` と、`kind` から日本語の文を作る関数を1つ書く。URL
  と例外の文は持たない(FR-014、FR-015、research R-02)
- [X] T009 [P] `src/core/messages.ts` に、Webview
  とのメッセージの型を1つだけ書く([contracts/webview-messages.md](contracts/webview-messages.md))。`state` は `Task.url` を含めない
- [X] T010 [P] [US1] プロパティテスト `test/property/sort.property.test.ts` を書く(入力順の入れ替えで結果が同じ、未完了が完了より前)。赤を確認する
- [X] T011 `src/core/sort.ts` に [docs/画面構成.md](../../docs/画面構成.md#課題の画面) の並び順を書く(T010 を通す)
- [X] T012 [P] ユニットテスト `test/unit/config.test.ts` を書く(`name` 1〜100文字・重複なし、`sources` 1つ以上、URL の形、`credentials` の重複、
  案件ごとに外して案件名とキーの名前だけ通知、値・クエリ・ユーザー情報を通知に入れない)。FR-012、FR-014、FR-018、SC-010。赤を確認する
- [X] T013 `src/config/settings.ts` に設定の読み取りと検査を書く(T012 を通す)。`projects` と `credentials` は `application` スコープだけから読み、
  ワークスペースの設定は読まない(FR-020)
- [X] T014 [P] ユニットテスト `test/unit/env.test.ts` を書く(環境変数がないとき、どの環境変数かだけを返す。値はエラーにも出さない)
- [X] T015 `src/config/env.ts` に、`process.env` を読む唯一の場所を書く(T014 を通す。FR-014)。`credentials` の `urlPrefix`
  に合う取得元にだけトークンを返す(FR-020)
- [X] T016 [P] ユニットテスト `test/unit/cache.test.ts` を書く(ファイルなし、壊れている、`version` 違いは空から始める。一時ファイル経由で保存する。
  どの案件も使わない取得元の項目を保存で消す。トークン・URL のクエリ・エラーの詳細を持たない)。FR-021、Q3、Q5、SC-006。赤を確認する
- [X] T017 `src/storage/cache.ts` に控えの読み書きを書く(T016 を通す)。取得元ごとに1項目で、
  複数の案件が同じ項目を共有する([contracts/cache-file.md](contracts/cache-file.md))
- [X] T018 [P] ユニットテスト `test/unit/http.test.ts`(MSW)を書く。別のホストへのリダイレクト、同じホストの `http://` へのリダイレクト、別のホストの次ページの URL は、
  通信0回・トークン送信0回で失敗になる。127.0.0.1 と localhost の `http://` だけ許可する。FR-018、SC-007。赤を確認する
- [X] T019 `src/adapters/http.ts` に、`redirect: "manual"` の `fetch`、ホストと `https://` の検査、ページ上限(20)の送り、HTTP 状態から
  `SourceError` への変換を書く(T018 を通す。research R-01)
- [X] T020 [P] プロパティテスト `test/property/page-limit.property.test.ts` を書く(どんな件数でも、呼び出しはページの上限を超えない)。T019 のページ送りを対象にする

**Checkpoint**: 型、設定、控え、HTTP が動く。ストーリーに進める。

---

## Phase 3: User Story 1 - 案件の課題を、保存した内容で見る (P1) 🎯 MVP

**Goal**: 案件を選ぶと、保存した内容の課題が、サービスを混ぜて決まった並び順で出る。通信はしない。

**Independent Test**: 控えを用意して案件を選び、3サービスの課題が並び順どおりに並び、通信が0回であること。

### Tests for User Story 1

- [X] T021 [P] [US1] E2E `test/e2e/view-project-tasks/view-all-services-of-a-project.test.ts` を書く。名前はシナリオの id にそろえる。
  偽の API `test/fake-api/server.ts`(`node:http`、127.0.0.1)を用意する。赤を確認する
- [X] T022 [P] [US1] E2E `test/e2e/view-project-tasks/view-one-service-of-a-project.test.ts` を書く
- [X] T023 [P] [US1] E2E `test/e2e/view-project-tasks/view-a-project-never-refreshed.test.ts` を書く。偽の API
  への通信が0回であることを見る(FR-003)
- [X] T024 [P] [US1] E2E `test/e2e/view-project-tasks/view-one-connection-of-a-project.test.ts` を書く(FR-019)
- [X] T024a [P] [US1] E2E `test/e2e/view-project-tasks/view-a-project-without-connections.test.ts` を書く。取得元のない案件が一覧に出ず、
  案件名だけで通知される(FR-023、FR-014)
- [X] T025 [P] [US1] ユニットテスト `test/unit/view-state.test.ts` を書く。範囲(案件、サービス、取得元)の絞り込みと、「最終更新」は見せている範囲の `fetchedAt`
  の最も古いもの、`null` が1つでもあれば未更新、を確かめる

### Implementation for User Story 1

- [X] T026 [US1] `src/core/view-state.ts` に、範囲ごとのタスクの絞り込みと「最終更新」を決める関数を書く(T025 を通す。FR-001、FR-002、FR-003、FR-019)
- [X] T027 [US1] `src/extension/tree.ts` に、案件、サービス、取得元の TreeView を書く([docs/画面構成.md](../../docs/画面構成.md#treeview))。
  取得元が0件の案件は出さない
- [X] T028 [US1] `src/extension/panel.ts` に Webview のパネルを書く。CSP は [docs/セキュリティ.md](../../docs/セキュリティ.md#webview)。
  `ready` を受けたら `state` を送る。通信しない
- [X] T029 [P] [US1] ユニットテスト `test/unit/webview-render.test.ts`(jsdom)を書く。題名などを `textContent` で入れ、`<script>` や HTML
  を含む題名が文字として出ること(FR-013)
- [X] T030 [US1] `src/webview/render.ts`、`src/webview/main.ts`、`webview/index.html` に一覧の描画を書く。`innerHTML` を使わない。
  サービスの印は範囲がサービスのときだけ出し、取得元のときは「案件の全部を見る」を出す(T029 を通す)
- [X] T031 [US1] `src/extension/activate.ts` と `package.json` の `contributes`(コマンド `taskMultiTracker.open`、設定
  `projects`・`credentials` の `scope: application` と JSON Schema)を書き、起動で設定と控えを読んで TreeView
  を出す([contracts/commands.md](contracts/commands.md))。T021〜T024、T024a を通す

**Checkpoint**: US1 だけで、保存した内容を見られる。

---

## Phase 4: User Story 2 - 更新で変わった課題だけを取る (P1)

**Goal**: 更新で見せている範囲の取得元から、前回以降に変わった課題だけを取り、一部が失敗しても他は新しくなる。

**Independent Test**: 3つの取得元で更新し、変わった課題だけが入れ替わる。1つを失敗させると前回の内容が残る。

### Tests for User Story 2

- [X] T032 [P] [US2] プロパティテスト `test/property/merge-diff.property.test.ts` を書く(`old` と `fetched` の `id` がすべて入り
  `fetched` が勝つ、2回統合しても同じ、`id` が重ならない)。赤を確認する
- [X] T033 [P] [US2] プロパティテスト `test/property/normalize.property.test.ts` を書く(日付は `YYYY-MM-DD` か `null`、`url` が
  `https://` で始まらない課題は Task にしない)。赤を確認する
- [X] T034 [P] [US2] ユニットテスト `test/unit/adapters/backlog.test.ts`(MSW)を書く。
  [docs/外部API.md](../../docs/外部API.md#backlog) の呼び方、`updatedSince`、20ページの上限、認証・404・429・その他の失敗の `kind`。赤を確認する
- [X] T035 [P] [US2] ユニットテスト `test/unit/adapters/github.test.ts`(MSW)を同様に書く
- [X] T036 [P] [US2] ユニットテスト `test/unit/adapters/github-projects.test.ts`(MSW)を書く。GraphQL は query だけで mutation
  を含まないこと(constitution II)
- [X] T037 [P] [US2] ユニットテスト `test/unit/adapters/gitlab.test.ts`(MSW)を同様に書く
- [X] T037a [P] [US2] ユニットテスト `test/unit/adapters/read-only.test.ts`(MSW)を書く。4つのアダプターを、更新と全部取り直しで
  動かし、MSW が受けた要求が GET か、GraphQL の query の POST だけであること(FR-011、constitution II)。赤を確認する
- [X] T038 [P] [US2] ユニットテスト `test/unit/refresh.test.ts` を書く。範囲の取得元だけ取る、失敗した取得元は前回のまま、取りきれなかった取得元は `fetchedAt` を進めず
  `complete: false`([data-model.md](data-model.md) の表)、実行中の2回目を受け付けない、失敗の通知とログにトークン・URL・例外の文がない。FR-004、FR-005、
  FR-014〜FR-016、SC-006
- [X] T039 [P] [US2] E2E `test/e2e/refresh-project-tasks/refresh-changed-tasks.test.ts` を書く。2回目の更新を受け付けないことを含む
- [X] T040 [P] [US2] E2E `test/e2e/refresh-project-tasks/keep-tasks-when-a-service-fails.test.ts` を書く
- [X] T041a [P] [US2] E2E `test/e2e/refresh-project-tasks/stop-before-all-changes-arrive.test.ts` を書く。ページの上限で止まった取得元は取れた分だけ入り
  `fetchedAt` が進まず、取りきれていないと伝える。429 は呼び出しの上限を伝え前回の課題が残る。FR-015、FR-016
- [X] T041 [P] [US2] E2E `test/e2e/guards/redirect-and-workspace-settings.test.ts` を書く。偽の API のリダイレクトと、ワークスペースの設定で
  URL を書き換えても通信0回(FR-018、FR-020、SC-007、SC-009)。シナリオの E2E とは別枠

### Implementation for User Story 2

- [X] T042 [US2] `src/core/normalize.ts` に、3サービスの課題を `Task` にそろえる共通の関数を書く(T033 を通す)
- [X] T043 [US2] `src/core/merge.ts` に差分の統合を書く(T032 を通す)
- [X] T044 [P] [US2] `src/adapters/backlog.ts` を書く(T034 を通す)
- [X] T045 [P] [US2] `src/adapters/github.ts` を書く(T035 を通す)
- [X] T046 [P] [US2] `src/adapters/github-projects.ts` を書く(T036 を通す)
- [X] T047 [P] [US2] `src/adapters/gitlab.ts` を書く(T037 を通す)
- [X] T048 [US2] `src/extension/refresh.ts` に更新を書く。取得元を1つずつ順に呼び、結果を控えに反映し、更新と全部取り直しで共有する「実行中」の印を置く(research R-04)。
  T038 を通す
- [X] T049 [US2] コマンド `taskMultiTracker.refresh`、Webview の `refresh` メッセージ、ステータスバーの実行中の表示、失敗と「取りきれていません」の通知を
  `src/extension/commands.ts`、`src/extension/status-bar.ts`、`package.json` に足す。通知は案件名、取得元の表示名、HTTP 状態の番号だけで作る。
  T039〜T041 を通す

**Checkpoint**: US1 と US2 が動く。

---

## Phase 5: User Story 3 - 全部取り直して消えた課題を片付ける (P2)

**Goal**: 全案件を前回の内容を使わず取り直し、元で消えた課題を外す。上限に届いたときは続きから取る。

**Independent Test**: 元から1件消えた状態で全部取り直し、その課題が消える。上限超えでは2回に分けて最後に消える。

### Tests for User Story 3

- [X] T050 [P] [US3] プロパティテスト `test/property/merge-full.property.test.ts` を書く(最後まで届いたら結果は取れた `id` の集まりと同じ、途中なら `id`
  が外れない、どこで止まっても何回かに分けて取れば1回で取ったときと同じ)。赤を確認する
- [X] T051 [P] [US3] ユニットテスト `test/unit/refetch.test.ts` を書く。古い順に取る、失敗した取得元と取りきれなかった取得元の課題を消さない、続きの途中の更新は `refetch`
  を変えない、確認を出さない。FR-006、FR-017、Q1、Q4
- [X] T052 [P] [US3] E2E `test/e2e/refetch-all-tasks/refetch-every-task.test.ts` を書く
- [X] T053a [P] [US3] E2E `test/e2e/refetch-all-tasks/keep-tasks-when-a-refetch-fails.test.ts` を書く。一部の取得元が失敗した全部取り直しで、
  その取得元の課題が消えず、失敗した取得元と理由、もう一度選ぶよう伝える。FR-017
- [X] T053 [P] [US3] E2E `test/e2e/refetch-all-tasks/refetch-in-several-rounds.test.ts` を書く。1回目は「まだあります」、2回目に続きから取れ、
  最後に消えた課題が外れる

### Implementation for User Story 3

- [X] T054 [US3] `src/core/merge.ts` に全部の統合を足す(`seenIds` と `refetch` の続き。T050 を通す。research R-05)
- [X] T055 [US3] 各アダプターに、古い順の取得と続きの位置の受け渡しを足す([docs/外部API.md](../../docs/外部API.md#全部取り直すときの並び))。T034〜T037
  に全部取り直しの場合を足して通す
- [X] T056 [US3] `src/extension/refetch.ts` に全部取り直しを書き(T051 を通す)、コマンド `taskMultiTracker.refetchAll` を `commands.ts`
  と `package.json` に足す。確認は出さない。T052、T053 を通す

---

## Phase 6: User Story 4 - ガントチャートと一覧を切り替え、サービスを隠す (P2)

**Goal**: 通信せずに、同じ課題を2つの形で見て、サービスを隠す。

**Independent Test**: 切り替えと隠しで通信が0回、保存した課題が減らない。

- [X] T057 [P] [US4] プロパティテスト `test/property/gantt.property.test.ts` を書く(棒の左端と幅は 0〜100% に収まる)。始まる日がない課題は期限だけの印にする。
  赤を確認する
- [X] T058 [P] [US4] E2E `test/e2e/switch-task-view/switch-between-gantt-and-list.test.ts` を書く。通信0回を見る(SC-002)
- [X] T059 [P] [US4] E2E `test/e2e/switch-task-view/hide-a-service.test.ts` を書く。保存した課題が減らないことを見る
- [X] T060 [US4] `src/core/gantt.ts` にガントの位置を書く(T057 を通す)
- [X] T061 [US4] `src/webview/gantt.ts` と `src/webview/main.ts` に、ガントと一覧の切り替え、サービスの印を足す。メッセージは送らず、Webview の中だけで行う。
  パネルを開くたびに全サービスを出す(Q2)。T058、T059 を通す

---

## Phase 7: User Story 5 - 課題を元のサービスで開く (P3)

**Goal**: 題名を選ぶと、元のページがブラウザで開く。

**Independent Test**: 題名を選び、元のページが開く。危ない id と URL では開かない。

- [X] T062 [P] [US5] ユニットテスト `test/unit/open-task.test.ts` を書く。控えにない `id`、`https://` でない場所、`@` 付き、ポート違いは開かず、
  大文字小文字だけ違うホストは開く。FR-009、SC-008。赤を確認する
- [X] T063 [P] [US5] E2E `test/e2e/open-original-task/open-a-task-in-its-service.test.ts` を書く
- [X] T064 [US5] `src/extension/open-task.ts` に `openTask` の処理を書く。Webview からは `id` だけを受け、URL は控えから引き、`hostname`
  を小文字にして取得元のホストと完全一致を確かめる(T062 を通す)。知らない種類と形の違うメッセージは捨てる。T063 を通す

---

## Phase 8: Polish

- [X] T065 [P] 実行時の依存が0であることと、トークンと URL がログと控えに出ないことを、`pnpm run test:coverage`
  とミューテーションテスト(`pnpm run test:mutation`)で確かめる。しきい値を下回る分のテストを足す
- [X] T066 [P] [docs/品質.md](../../docs/品質.md#品質ゲート) の13の検査を、終了コードで1つずつ通す。`quickstart.md` の手順で確かめる
- [X] T067 [P] `README.md` に、`.vsix` の入れ方、設定の書き方、環境変数の置き方を利用者目線で足す(開発者向けは `CONTRIBUTING.md`)
- [X] T068 実装が終わったら、PR の前に `pdd-verify` で製品モデルと実装を突き合わせる。食い違いは止めて人に聞く

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 → ストーリー。Phase 2 が終わるまでストーリーに進めない。
- US1(P1)は Phase 2 だけに依存する。US2(P1)は US1 の画面と Phase 2 に依存する。
- US3 は US2 のアダプターと更新の流れに依存する(T054 は T043 のファイルに足す。T055 は T044〜T047 に足す)。
- US4 は US1 の Webview に依存し、US2・US3 とは独立している。US5 は US1 の Webview と控えに依存する。
- ストーリーの中は、テスト(赤を確認)→ 実装 → 通す、の順。同じファイルを触るタスクは並行しない。

### Parallel Examples

- Phase 2: T007、T008、T009 と、各テストの T010、T012、T014、T016、T018
- US2: アダプターのテスト T034〜T037 と、実装 T044〜T047(別ファイル)
- US3 と US4 は、US2 の後に別々に進められる

## Implementation Strategy

- **MVP**: Phase 1、Phase 2、US1(P1)。保存した内容を見張り台として見られるところまで。
- 次に US2(P1)で更新を足し、使える形にする。その後、US3、US4、US5 を順に足す。
- 各ストーリーの終わりに、そのストーリーの E2E を通してから次に進む。
- **設計の PR**: plan.md の Design Feedback は、docs/ の行が #7、product-model/ の行が #8。どちらもマージされる前でも、
  実装とテストは進めてよい。
- 設計の PR(plan.md の Design Feedback)がマージされる前でも、この機能の実装はできる。ただし、機能の PR はそれらがすべて
  マージされてからマージする([AGENTS.md](../../AGENTS.md))。
