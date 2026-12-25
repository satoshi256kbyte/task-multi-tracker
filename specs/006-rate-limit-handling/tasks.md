# Tasks: 呼び出しの上限の扱い(rate-limit-handling)

**Input**: [plan.md](plan.md)、[spec.md](spec.md)、[data-model.md](data-model.md)、[research.md](research.md)、
[contracts/rate-limit.md](contracts/rate-limit.md)、[quickstart.md](quickstart.md)

**Tests**: テストを作る。constitution の原則 IV と [docs/品質.md](../../docs/品質.md) が求める。ビジネスロジックはユニットとプロパティ、
製品モデルのシナリオ2つは E2E を1つずつ。スクリプトや文書の中身を読むテストは作らない。

**Organization**: ユーザーストーリーごとに分ける。型と決まりの正本は [docs/](../../docs/README.md)。ここでは繰り返さない。

**Gate**: 設計 PR #44 と #46 はマージ済み。#46(spec.md の Design Feedback 5行)もマージ済み。
実装中に `product-model/`、`docs/`、constitution は書き換えない。
食い違いを見つけたら止めて人に聞く。製品のコードに、テストのための分岐は入れない。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別のファイルで、未完了のタスクに依存しないので並行できる
- **[Story]**: US1〜US3(spec.md のユーザーストーリー)

## Phase 1: Setup

- [x] T001 `pnpm install --frozen-lockfile` が終了コード0で通ることを確かめる。実行時の依存は足さない(plan Technical Context)

---

## Phase 2: Foundational(すべてのストーリーの前提)

**⚠ CRITICAL**: このフェーズが終わるまで、ストーリーの作業を始めない。

- [x] T002 [P] ユニットテスト `test/unit/rate-limit.test.ts` を書く。FR-002 の表の全行(3サービス × 429、403+残り 0、403+待つ秒数、その他の 403。
  GitLab の 403 の `Retry-After` は上限にしない)、FR-005 の待つ時間(秒数、戻る時刻、1分未満は 1、数でない・過去・24時間より先は `null`)、
  `parseRemaining` が「0 以上の整数か `null`。数でない、負、小数、長い文字列、改行を含むものは `null`」であること。赤を確認する
- [x] T003 `src/core/rate-limit.ts` に `classifyRateLimit(service, status, headers, now)` と
  `parseRemaining(service, headers)` を書く
  (T002 を通す。FR-001、FR-002、FR-005、FR-010。ヘッダーは小文字の名前の辞書。`Date.now()` を呼ばず `now` を受け取る。research R-02、R-07)
- [x] T004 [P] プロパティテスト `test/property/rate-limit.property.test.ts` を書く。どんなヘッダーの値でも、`limited` は真偽、
  `waitMinutes` は `null` か 1 以上 1,440 以下の整数、`parseRemaining` は 0 以上の整数か `null` になること(FR-009、SC-004)。
  T003 のあとに通す
- [x] T005 [P] ユニットテスト `test/unit/usage-line.test.ts` を書く。「{取得元の名前}: 呼び出し {n} 回(課題 {a}、状態 {b}、コメント {c})」、
  残りが 0 以上の整数のときだけ「、残り {x}」(千の区切りは「,」。例: 4,998)、`null` や不正値では付けないこと、呼び出し 0 回の行。
  プロパティで、改行や長い文字列の残りが行に入らないこと(FR-008、SC-005)。赤を確認する
- [x] T006 `src/core/usage-line.ts` に `formatUsageLine(label, usage)` を書く(T005 を通す。契約は [contracts/rate-limit.md](contracts/rate-limit.md))。
  `CallUsage`、`CallKind` の型は `src/core/types.ts` か `src/adapters/types.ts` に置く(data-model.md)
- [x] T007 [P] ユニットテスト `test/unit/errors.test.ts` に、`SourceError.waitMinutes` を付けたときの文
  「あと n 分ほど待ってからもう一度押してください」と、付けないときの今の文を足す。`kind: "rateLimit"` の文に URL とトークンが入らないこと(FR-006)。赤を確認する
- [x] T008 `src/core/errors.ts` に `waitMinutes?: number` と文を足す。`src/core/messages.ts` の `SourceStatus.error` に
  `waitMinutes?: number`、
  `CommentStatus` に `"rateLimited"` を足す(T007 を通す。data-model.md の型の差分。`cache.json` は版 4 のまま変えない)
- [x] T009 [P] `test/fake-api/server.ts` に、返事のヘッダー(残りの数、待つ秒数、戻る時刻)と、429、上限の 403、上限でない 403、
  残り 0 の成功の返事を、サービスとページごとに指定できる口を足す。呼び出しを数えて確かめられるようにする
- [x] T010 [P] ユニットテスト `test/unit/http.test.ts` に、`requestJson` と `collectPages` の約束を足す(MSW)。
  (1) 成功の返事の残りを読み `CallMeter` を更新し、0 なら `exhausted` が立つ、読めない返事では前の値を残す
  (2) 429 と上限の 403 は `rateLimit` を投げ、`waitMinutes` を付ける。上限でない 401、403 は今のまま `auth`
  (3) 通信の例外も呼び出しに数え、URL の検査で拒否したものは数えない (4) `exhausted` で `collectPages` はそのページの中身を使って止め、`next` を返す。
  赤を確認する
- [x] T011 `src/adapters/http.ts` に `CallMeter` と、ヘッダーの読み取り、429 と上限の 403 の変換を書く。`collectPages` に `shouldStop` を足す。
  `FetchOptions`(`src/adapters/types.ts`)で `CallMeter` を渡し、呼び出しの種類(課題、状態、コメント)は呼ぶ側が渡す(T010 を通す。
  FR-001、FR-002、FR-004。data-model.md、research R-01、R-03)

**Checkpoint**: 判定、行、メーター、エラーの型がそろった。

---

## Phase 3: User Story 1 - 上限に当たったら、待つ時間が分かる(Priority: P1)

**Goal**: 429 と上限の 403 で、取得元は前回のままになり、エラー行に「あと n 分」か「時間をおいて押す」が出る。

**Independent Test**: 取得元2つの片方が 429 か「403 で残りが 0」を返す。エラー行に「あと n 分」が出て、断られた側が前回のままで、もう片方が新しくなる。

- [x] T012 [P] [US1] ユニットテスト `test/unit/refresh.test.ts` と `test/unit/refetch.test.ts` に、最初の呼び出しから 429 か上限の 403 で断られたとき、
  その取得元の課題と `fetchedAt` が前回のままで、`SourceOutcome.error` に `waitMinutes` が入り、ほかの取得元は新しくなること
  (FR-003、FR-006、SC-006)。待つ時間が不明なときは `waitMinutes` なし。上限でない 403 は `auth` のまま(FR-002)。赤を確認する
- [x] T013 [US1] 4つのアダプター(`src/adapters/backlog.ts`、`github.ts`、`gitlab.ts`、`github-projects.ts`)が、
  `requestJson` の `rateLimit` を
  そのまま投げることを確かめ、サービスを `classifyRateLimit` に渡す(T012 を通す。FR-010)。アダプター別のテスト
  `test/unit/adapters/*.test.ts` に、3サービスのヘッダーの名前の違いを足す
- [x] T014 [US1] `src/extension/refresh.ts` と `src/extension/refetch.ts` で、
  `rateLimit` の `SourceError` を `SourceOutcome.error` にし、
  `SourceStatus.error.waitMinutes` に写す。`src/webview/render.ts` が、既存のエラー行に `textContent` で「あと n 分」を足す
  (`test/unit/webview-render.test.ts` に先に足して赤を確認する。FR-006)
- [x] T015 [US1] E2E `test/e2e/refresh-project-tasks/stop-before-all-changes-arrive.test.ts` に、取得元2つの片方が 429(待つ秒数つき)と、
  上限の 403 を返す場面を足す。エラー行の「あと n 分」、断られた取得元の課題と最終更新が前回のまま、もう片方が新しいことを見る。
  `keep-tasks-when-a-service-fails.test.ts` に、残りも待つ秒数もない 403 が、上限ではなくトークンの期限切れか権限不足と出ることを足す
  (FR-001〜FR-003、FR-006、FR-010)

**Checkpoint**: US1 が単独で動く。ここで止めて確かめられる(MVP の半分)。

---

## Phase 4: User Story 2 - 残りが 0 になったら、そこで止めて取れた分を使う(Priority: P1)

**Goal**: 残り 0 の返事の中身を使い、その取得元のあとの呼び出しをやめる。課題が残り 0 で止まったときだけ `fetchedAt` を進めない。
同じ取得元を共有する案件は、同じ更新の中で止める。

**Independent Test**: 2ページ目の残りが 0 になる取得元で、3ページ目、コメント、状態を呼ばず、1〜2ページ目が統合され、`fetchedAt` が進まない。

- [x] T016 [P] [US2] ユニットテスト `test/unit/adapters/*.test.ts`(backlog、github、gitlab、github-projects、comments、review-github、review-gitlab)に、
  `exhausted` のあと次のページ、コメント、状態を呼ばないこと(呼び出し 0 回。SC-003)、そのページの課題は返ることを足す。
  課題の最後のページで残り 0 のときは取りきれたもの(`next === null`)として返ること(FR-004)。赤を確認する
- [x] T017 [US2] 各アダプターのページ送り、コメント、状態の読み取りで、`CallMeter.exhausted` を見て次の呼び出しをやめる。
  呼び出しの種類を `requestJson` に渡す(T016 を通す。contracts の「アダプターの約束」、research R-03、R-04)。
  GitHub の Projects は課題と状態が同じ呼び出しなので課題に数える。GraphQL 本文の `errors` は上限と見分けない(research R-06)
- [x] T018 [P] [US2] ユニットテスト `test/unit/refresh.test.ts` と `test/unit/merge.test.ts` に、spec.md User Story 2 の表の7行
  (課題の途中のページで 429・上限の 403 は、取れた分を捨て、最初の断りと同じ扱い)
  (コメントの429・上限の 403 で `commentsSince` を進めないことと、最初の断りで `review` が `null` になることを含む)を足す
  (`fetchedAt`、`commentsSince`、`review` の扱いと、取りきれていない・コメントを取りきれていない・状態を読めていない表示)。
  課題があとに呼ぶページを残して止まったときは
  取れた PR と MR の `review` を前回のままにし(表の1行目)、課題の最後の呼び出しで残り 0 のときだけ
  取れた PR と MR を `null` にする(表の2行目)。
  `CommentStatus` の `"rateLimited"`。赤を確認する
- [x] T019 [US2] `src/extension/refresh.ts` の `applyResult` と `applyComments`、`src/core/merge.ts` に、表の7行
  (途中のページの 429・上限の 403 は失敗として前回のまま)
  (コメントは残り 0 と、429・上限の 403 で分ける)を実装する
  (T018 を通す。
  コメントが 429 か上限の 403 のときは `commentsSince` と `commentRefs` を前回のままにし、
  最初の呼び出しから断られたときは `forgetSourceReviews` で `review` を `null` にする。
  FR-003、FR-004、SC-002。
  コメントの `rateLimit` は `failed` と区別して `rateLimited` にする。`ReviewResult.failed` は今の決めのまま)。
  画面の文(取りきれていないこと、全部取り直すで続きを取れること、コメントと状態の未取得)を `src/webview/render.ts` に足し、
  `test/unit/webview-render.test.ts` を先に書いて赤を確認する(FR-006)
- [x] T020 [P] [US2] ユニットテスト `test/unit/refetch.test.ts` に、全部取り直しの途中で残り 0 で止まったとき、取れた分を上書きし、
  まだ取れていない課題は前回のまま残し、続きの位置を覚えて、次の全部取り直しが続きから始まること。429 と上限の 403 は前回のままにすること
  (spec.md User Story 2 の受け入れ5、Edge Cases)を足す。赤を確認する
- [x] T021 [US2] `src/extension/refetch.ts` に、T020 の動きを実装する(T020 を通す)
- [x] T022 [P] [US2] ユニットテスト `test/unit/refresh.test.ts` に `RateLimitGate` を足す。同じ更新の中の同じ取得元の key の2回目以降は、
  通信せずに登録した `SourceError` を返すこと(残り 0 のときは `waitMinutes` なし)。次の更新では空から始まること。待つ時間が残っていても、
  更新を押せば呼ぶこと(FR-007、FR-011)。赤を確認する
- [x] T023 [US2] `src/extension/refresh.ts` に `RateLimitGate`(メモリだけ)を足し、`refreshSources` と `refetchSources` に渡す。
  `src/extension/commands.ts` が更新と全部取り直しごとに作る(T022 を通す。research R-05。保存しない。自動の待機と再試行は作らない)
- [x] T024 [US2] E2E `test/e2e/refresh-project-tasks/stop-before-all-changes-arrive.test.ts` に、残り 0 の返事で次のページ、コメント、状態を呼ばず、
  取れた分が出て最終更新が進まない場面、同じ取得元を使う2つの案件で2つ目の案件は呼ばない場面、時間が残っていても更新を押せば呼ぶ場面を足す
  (FR-003、FR-004、FR-007、FR-011)

**Checkpoint**: US1 と US2 が動く。ここで止めて確かめられる(MVP)。

---

## Phase 5: User Story 3 - 取得元ごとの呼び出し数を、出力チャネルで確かめる(Priority: P2)

**Goal**: 更新と全部取り直しの終わりに、取得元ごとに1行が出力チャネルに出る。

**Independent Test**: 3サービスで更新と全部取り直しを行い、行の形と、URL、トークンが入らないことを見る。

- [ ] T025 [P] [US3] ユニットテスト `test/unit/refresh.test.ts` と `test/unit/refetch.test.ts` に、`SourceOutcome.usage` が、失敗した取得元でも数えた分を持つこと、
  同じ取得元を共有する案件の呼び出しの数は1回の更新で合計して1行になること、環境変数がない取得元は「呼び出し 0 回」になることを足す
  (FR-008、SC-005)。赤を確認する
- [ ] T026 [US3] `src/extension/refresh.ts` と `src/extension/refetch.ts` で `SourceOutcome.usage` を集める。
  `src/extension/commands.ts` が、
  取得元ごとに `formatUsageLine` の結果を、既存のトークンの値を `***` に置き換える関数を通して、出力チャネルへ1行書く(T025 を通す)。
  取得元の名前は、ホストとパスだけから作る(クエリとユーザー情報は除く。FR-006、FR-008)
- [ ] T027 [P] [US3] ユニットテスト(`test/unit/refresh.test.ts` か `test/unit/commands` 相当の既存のテスト)に、Backlog の `apiKey`、
  URL のクエリ、ユーザー情報、トークンが行に入らないことを足す(spec.md User Story 3 の受け入れ4)。T026 のあとに通す。
  User Story 3 は製品モデルのシナリオを持たないので、E2E は足さない

**Checkpoint**: 3つのストーリーがそろった。

---

## Phase 6: Polish & Cross-Cutting Concerns

- [ ] T028 [P] `stryker.conf.json` の範囲に `src/core/rate-limit.ts` と `src/core/usage-line.ts` を入れる(plan Technical Context)
- [ ] T029 [P] `pnpm run check:read-only` が、新しい呼び出しを止めないことと、書き込み系の呼び出しがないことを確かめる(constitution II)
- [ ] T030 docs/品質.md の品質ゲートを順に動かす
  (`pnpm run format:check && pnpm run lint && pnpm run check:read-only && pnpm run typecheck`、`pnpm run test:coverage`、
  `pnpm run test:mutation --incremental`、`pnpm run package`、`pnpm run test:e2e`)。合否は終了コードで決める。
  [quickstart.md](quickstart.md) の対応表のシナリオ2つがすべて通ることを確かめる
- [ ] T031 `markdownlint-cli2` を `specs/006-rate-limit-handling/` に通す(`product-model/` を変えていないので `pdd-kit lint` は不要)
- [ ] T032 手動の確認([quickstart.md](quickstart.md) の2項目)。本物の GitHub、GitLab、Backlog で、出力チャネルに1行ずつ出て、
  ヘッダーが読めるときは「残り」が付くこと、行に URL、`apiKey`、トークンが入っていないこと。確かめられないときは、未確認と報告する
- [ ] T033 機能の PR を出す前に、plan.md の Design Feedback の設計 PR(#44 と #46)が main にマージされているか `gh pr view` で確かめる。
  main が進んでいれば取り込む。マージされていなければ、機能の PR はマージせず、人に知らせる
- [ ] T034 PR を出す前に `pdd-verify` で製品モデルと実装を突き合わせる(AGENTS.md)。食い違いは止めて人に聞く

---

## Dependencies & Execution Order

- Setup(T001)→ Foundational(T002〜T011)→ ストーリー。
- Foundational の中: T003 は T002 のあと、T004 は T003 のあと、T006 は T005 のあと、T008 は T007 のあと、T011 は T010 のあと。
  T009 は別のファイルなので並行できる。
- US1(T012〜T015)は Foundational のあとに始める。US2(T016〜T024)は US1 の T014(エラー行の写し)と T011 に依存する。
  US3(T025〜T027)は T006、T011、T014 に依存し、US2 の T023 と同じ `refresh.ts` を触るので、US2 のあとに行う。
- Polish は、すべてのストーリーのあと。T033 は PR を出す前。
- 各ストーリーは、テストを書いて赤を確認してから実装する。

### Parallel Opportunities

- Foundational: T002、T005、T007、T009、T010(別のテストとファイル)。
- US2: T016、T018、T020、T022(別のテスト。ただし `refresh.test.ts` を共有する T018 と T022 は同時に編集しない)。
- 同じファイルを触るもの(`src/extension/refresh.ts`: T014、T019、T023、T026)は、順番に行う。

## Implementation Strategy

1. MVP: Setup、Foundational、US1、US2 まで。上限の判定と待つ時間が出て、残り 0 で止まり、取れた分が残る状態で止めて確かめる。
2. US3(出力チャネルの行)を足す。
3. Polish で、品質ゲートと `pdd-verify` を通す。
