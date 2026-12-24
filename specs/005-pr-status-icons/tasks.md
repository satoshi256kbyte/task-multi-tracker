# Tasks: サービス・種類のアイコンと PR/MR の状態の札(pr-status-icons)

**Input**: [plan.md](plan.md)、[spec.md](spec.md)、[data-model.md](data-model.md)、[research.md](research.md)、
[contracts/](contracts/)、[quickstart.md](quickstart.md)

**Tests**: テストを作る。constitution の原則 IV と [docs/品質.md](../../docs/品質.md) が求める。ビジネスロジックはユニットとプロパティ、
そのほかは E2E だけ。スクリプトや文書の中身を読むテストは作らない。001〜003 の構成への差分だけを書く。

**Organization**: ユーザーストーリーごとに分ける。型と決まりの正本は [docs/](../../docs/README.md)。ここでは繰り返さない。

**Gate**: 設計の PR #35、#36、#38 は main にマージ済みで、このブランチに取り込み済み。004-pr-branches(PR #37)も取り込み済みで、
控えは版 4、`Task.review`、ガントの枝の行、サービスと種類のアイコンの画像と CSS はすでにある。ここには、足りない作業だけを書く。
plan.md の Design Feedback の最後の行(`reviewFailed` の項目名)は、設計 PR #41(未マージ)がある。実装に進むには足りる。
`reviewFailed` は Webview へ送る取得元ごとの状態の真偽値で、控え(cache.ts)には入れない。
実装中に product-model/ と docs/ は書き換えない。食い違いを見つけたら止めて人に聞く。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別のファイルで、未完了のタスクに依存しないので並行できる
- **[Story]**: US1〜US5(spec.md のユーザーストーリー)

## Phase 1: Setup

- [X] T001 前提: 004-pr-branches をこのブランチに取り込む。済み(`src/core/types.ts` に `Task.refs`、`Task.review`、
  `src/storage/cache.ts` が版 4、
  `src/core/branches.ts` と枝の行がある)
- [X] T002 `pnpm install --frozen-lockfile` が終了コード0で通ることを確かめる。追加の実行時の依存はない(plan Technical Context)

---

## Phase 2: Foundational(すべてのストーリーの前提)

**⚠ CRITICAL**: このフェーズが終わるまで、ストーリーの作業を始めない。

- [X] T003 [P] ユニットテスト `test/unit/tags.test.ts` を書く。FR-005 の表の全行、`deriveTags` の決め方
  ([data-model.md](data-model.md) の1〜4)、課題と完了したものは空、`review` が `null` なら `unknown` だけ(下書きなら `draft` も)、
  CI が `null` なら CI の札なし、`conflict` が `null` と false なら札なし、`tagRank` の順位
  (競合 0、CI ✗ 1、要修正 2、不明 3、CI … 4、未承認 5、下書き 6、承認済み 7、CI ✓ 8)、`topRank` が札なしで無限大、
  `matchesTags` が空で true、`countTags` が9項目すべて(0 件も)を返すこと。赤を確認する
- [X] T004 `PullRequestState` と `Task.review` は `src/core/types.ts` に済み。足りない `SourceStatus.reviewFailed`(未設定は false。
  `src/core/messages.ts` の `SourceStatus`)と、`TaskView` に `review` を含めること(今は `Omit` で除いている)を足す。
  `src/core/tags.ts` に `Tag`、`deriveTags`、`tagRank`、`topRank`、`matchesTags`、`countTags` を書く(T003 を通す。FR-005〜FR-008、FR-019、FR-020)
- [X] T005 [P] プロパティテスト `test/property/tags.property.test.ts` を書く。(1) 札の順で並べた結果が `tagRank` の順位どおりで、
  同じ順位の中は期限の順、さらに `id` の昇順 (2) 絞り込みは選んだ札のどれかを持つ開いている PR/MR だけで、課題とマージ済みと閉じたものを含まない
  (3) 札の数が見えている行の数と合う (4) 状態を読めなかった開いたものは `unknown` が1つだけで、承認、CI、競合の札がない
  (5) GitHub と GitLab の写しが同じ入力の意味で同じ承認になる([docs/品質.md](../../docs/品質.md))。`test/helpers/arbitraries.ts` に
  `review` を足す。赤を確認する(T004 のあと、T010 と T011 の写しの部分は各アダプターのあとに通る)
- [X] T006 [P] ユニットテスト `test/unit/contrast.test.ts` を書く。WCAG の相対輝度の式で、塗りの札(要修正、CI ✗、競合)の文字と塗りの色が、
  明るいテーマと暗いテーマの両方で 4.5:1 以上、アイコンの色(テーマの文字の代表値)と背景が 3:1 以上であること(FR-003、FR-008)。
  色の組は [docs/画面構成.md](../../docs/画面構成.md#課題の画面) の値を定数で持つ。赤を確認する
- [X] T007 `src/core/contrast.ts` に、相対輝度とコントラスト比の関数を書く(T006 を通す。research R-05)
- [X] T008 版 4 と `review` の検査(外れた値は `null`、控え全体は捨てない)のユニットテストは、`test/unit/cache.test.ts` に済み
- [X] T009 [P] 版が違う控えを捨てたときだけ、「保存した内容の形が変わりました。全部取り直してください」と通知する
  (`src/core/messages.ts` の文と、`src/storage/cache.ts` の呼び出し側。FR-015、[docs/全体構成.md](../../docs/全体構成.md))。今の `src/` には
  この文がない。ユニットテストを先に書いて赤を確認する。`cache.ts` の版 4 と `review` の検査は済みで、変えない
- [X] T010 `review` が前回の値を引き継がれるユニットテストは、`test/unit/merge.test.ts` に済み
- [X] T011 [P] `src/core/merge.ts` と `test/unit/merge.test.ts` に、読めたものだけ `review` を置き換えること、完了したものと読めなかった開いているものは
  `null` にすることを足す(引き継ぎは済み。FR-016)。テストを先に書いて赤を確認する
- [X] T012 [P] `test/fake-api/server.ts` に、GitHub(リポジトリと Projects の `items`)と GitLab の GraphQL の状態を返す口を足す。
  下書き、承認済み、要修正、未承認、CI の3状態と CI なし、競合あり、競合の計算中、マージ済み、閉じたもの、状態の失敗(通信の失敗、429、
  HTTP 200 で `errors` あり)を切り替えられるようにする。127.0.0.1 だけで立てる。製品のコードにテスト用の分岐は入れない

**Checkpoint**: 札の関数、コントラスト比、控え(版 4)、統合が通る。ストーリーに進める。

---

## Phase 3: User Story 1 - 元のサービスと種類をアイコンで見分ける(Priority: P1) 🎯 MVP

**Goal**: 一覧とガントの名前の列に、サービスと種類のアイコンを、名前つきで出す。

**Independent Test**: 3サービスの課題、GitHub の PR、GitLab の MR を用意し、一覧とガントで、アイコンと名前を確かめる。外部への通信は0回。

- [X] T013 [P] [US1] `media/icons/` には、GitHub の明るい版と暗い版、GitLab、課題、PR のアイコンが済み。足りないものだけを足す。
  「不明」のサービスと種類の印、マージリクエスト用の印が要るか(docs は MR も `git-pull-request`)を確かめて足す。
  出どころとライセンスを `media/icons/NOTICE.md` に書く(今はない。research R-04)。「不明」の印を足したら、`webview/index.html` に CSS も足す。
  **Backlog のロゴ(PNG)は作らない**(設計 PR #38、文字の「Backlog」)。FR-003
- [X] T014 [P] [US1] ユニットテスト `test/unit/webview-render.test.ts`(jsdom)に、一覧の行とガントの課題の行に `icon-service` と `icon-kind` が出ること
  (枝の行は済み。Backlog が文字の「Backlog」であることも済み)、
  `title` と `aria-label` が「GitHub のプルリクエスト」の形であること、サービスと種類の固定の表にない値は「不明」のアイコンと名前になること(今の `icons()` は表にない値を守っていない)、
  題名と取得元の名前の HTML 風の文字が文字として出ること(`textContent`)、種類とサービスの文字の列がアイコンに置き換わっていることを足す。赤を確認する
- [X] T015 [US1] `src/webview/render.ts` の `icons()`(枝の行で済み)を、一覧の行(`taskRow`)とガントの課題の行にも付ける。一覧の「種類」と「サービス」の列は
  アイコンに置き換える。サービスと種類の固定の表を守り、表にない値は「不明」にする。値をパスや文字列に使わない(T014 を通す。FR-001、FR-002、FR-017。
  [contracts/pr-status-ui.md](contracts/pr-status-ui.md))
- [X] T016 [US1] `src/extension/panel.ts` の CSP の `img-src ${cspSource}` と、`{{media}}` の置き換え、
  `webview/index.html` のアイコンの CSS
  (GitHub の明るい版と暗い版、種類のマスク、Backlog の文字)は済み
- [X] T017 [US1] E2E `test/e2e/switch-task-view/see-pull-request-states-at-a-glance.test.ts` を作り、まずアイコンの受け入れシナリオ(US1 の 1〜4)を書く。
  枝の行は `see-pull-requests-under-their-tasks` に済み。
  3サービスと3種類のアイコンと名前(Backlog は文字)、一覧とガントの名前の列、外部への通信0回を確かめる(SC-001、SC-005)。
  テーマの切り替えでの見え方は手動で確かめる

**Checkpoint**: US1 が単独で確かめられる。

---

## Phase 4: User Story 2 - 開いている PR/MR の状態を札で見る(Priority: P1)

**Goal**: 開いている PR/MR の題名の右に、札(下書き、承認、CI、競合、不明)を出す。

**Independent Test**: 全種類の状態の PR/MR、マージ済み、閉じたもの、状態を読めなかったものを用意し、一覧で札の有無と文字を確かめる。
用意した状態を直接入れた画面なら、読み取りの前でも確かめられる。US3 の読み取りが入るまで、T020 の E2E は通らない(T020 は US3 のあとに通す)。

- [X] T018 [P] [US2] ユニットテスト `test/unit/webview-render.test.ts` に、札が題名の右に下書き、承認(または不明)、CI、競合の順で出ること、
  `textContent` が表の文字だけであること、札が `button` でなく押しても何も起きないこと、問題のある札(要修正、CI ✗、競合)だけが塗りの
  クラスを持つこと、「不明」が点線の枠のクラスだけであること、課題と完了したものに札がないこと、札が折り返す(切り捨てない)クラスを持つことを足す。赤を確認する
- [X] T019 [US2] `src/webview/render.ts` に、札の描画を足す。`deriveTags` の結果だけを使い、札の文字は固定の表から選ぶ。
  色と大きさ(本文より小さく、角を丸めた帯)は [docs/画面構成.md](../../docs/画面構成.md#課題の画面) の値、色の定数は T007 の `contrast.ts` と同じものを使う
  (T018 を通す。FR-004〜FR-008、FR-017)
- [X] T020 [US2] E2E `test/e2e/switch-task-view/see-pull-request-states-at-a-glance.test.ts` に、札の受け入れシナリオ(US2 の 1〜7)を足す。
  下書き、承認3つ、CI 3つ、CI なし、競合、競合の計算中、マージ済み、閉じたもの、状態を読めなかったもの(「不明」1つ、下書きも出る)を確かめる
  (SC-002)。T022 のあと、状態の読み取りが入ってから通す

**Checkpoint**: 札の見た目が通る。読み取りは US3。

---

## Phase 5: User Story 3 - 更新のたびに状態を読み直す(Priority: P1)

**Goal**: 更新と全部取り直しのたびに、開いている PR/MR の状態を、取得元ごとにまとめて読み直す。失敗しても課題の取得を残す。

**Independent Test**: 更新の時刻が同じで CI と承認だけが変わった返事で札が変わる。状態の取得だけの失敗で「不明」、最終更新が進み、エラー行が1行出る。

- [X] T021 [P] [US3] ユニットテスト `test/unit/adapters/review-github.test.ts`(MSW)に、
  `pullRequests(states: OPEN, first: 100, after:)` の GraphQL query だけを
  使うこと、承認(要修正が1つでもあれば要修正、なければ承認が1つでもあれば承認済み、どちらもなければ未承認)、CI(`SUCCESS`、
  `FAILURE`/`ERROR`、`PENDING`/`EXPECTED`、`statusCheckRollup` が `null`)、競合(`CONFLICTING`、`MERGEABLE`、`UNKNOWN`)の写し、
  `reviewDecision` を使わないこと、1ページ 100 件、取得元ごとに 20 ページで止まり読めなかったものは `null`、
  HTTP 200 の `errors` と 429 と通信の失敗で失敗を返し `errors` の文面をどこにも入れないことを足す。赤を確認する
- [X] T022 [US3] `src/adapters/review-github.ts` を作り、リポジトリの `pullRequests` を読む関数を書く(T021 を通す。FR-009〜FR-012、FR-014。
  [docs/外部API.md](../../docs/外部API.md#開いているプルリクエストとマージリクエストの状態承認ci競合))。呼び先は課題と同じホスト、トークンも同じもの。
  `mutation` を書かない。失敗は握りつぶさず「状態の失敗」の値で返す
- [X] T023 [P] [US3] ユニットテスト `test/unit/adapters/review-gitlab.test.ts`(MSW)に、`project(fullPath:)` の
  `mergeRequests(state: opened, first: 100, after:)` だけを使うこと、
  承認(`REQUESTED_CHANGES`、`approvedBy`)、CI(`headPipeline.status` の
  `SUCCESS`、`FAILED`、`CREATED`〜`SCHEDULED` が `running`、`CANCELED` など4つと `headPipeline` なしが `null`)、競合(`conflicts`)の写し、
  `approved` を使わないこと、20 ページの上限、`errors`、429、通信の失敗を足す。赤を確認する
- [X] T024 [US3] `src/adapters/review-gitlab.ts` を作る(T023 を通す。FR-009〜FR-012、FR-014)
- [X] T025 [P] [US3] ユニットテスト `test/unit/adapters/github-projects.test.ts` に、`items` の取得で `PullRequest` に承認、CI、競合の項目が足され、
  呼び出しが増えないこと、状態のページを別に数えず `items` のページの上限に従うことを足す。赤を確認する
- [X] T026 [US3] `src/adapters/github-projects.ts` の `PullRequest` に状態の項目を足し、`review` に写す。写しの関数は `review-github.ts` と共有する
  (T025 を通す。FR-009)
- [X] T027 [P] [US3] ユニットテスト `test/unit/adapters/read-only.test.ts` に、状態の取得が GraphQL の `query` だけで `mutation` を含まないこと、
  トークンとその一部がエラー、ログ、控えに出ないことを足す。`pnpm run check:read-only` の対象に `review-*.ts` が入っていることも確かめる。
  赤を確認する(FR-014、constitution II)
- [X] T028 [US3] `src/adapters/index.ts` で、課題とプルリクエストを取り終えたあとに、取得元ごとに状態を読んで `review` を付ける。
  読めなかった開いているものは `review` を `null`、完了したものも `null` にする。状態の失敗は `reviewFailed` に入れ、課題の取得の結果は変えない
  (T027 を通す。FR-009、FR-011、FR-012、FR-016)
- [X] T029 [P] [US3] ユニットテスト `test/unit/refresh.test.ts` と `test/unit/refetch.test.ts` に、更新と全部取り直しの両方で状態を読み直すこと
  (更新の時刻が同じでも)、状態の取得だけが失敗したとき課題と PR/MR は成功のまま残り `fetchedAt` が進むこと、
  課題のページの上限に届いたときだけ `fetchedAt` が進まないこと、`reviewFailed` が立つこと、前回の札が残らず `review` が `null` になること、
  画面を開く、起動するときは状態を読まないこと(FR-013)を足す。赤を確認する
- [X] T030 [US3] `src/extension/refresh.ts` と `src/extension/refetch.ts` に、状態の読み直しと `reviewFailed` の記録を足す(T029 を通す。
  FR-009、FR-012、FR-013、FR-016)。`src/core/messages.ts` に、エラー行の文「{取得元の名前}: 一部の PR と MR の状態を読めていません(「不明」と
  出ています)。もう一度更新を押してください」を足す。サービスの文面や URL を入れない。課題のエラー、コメントの行と混ぜず、取得元ごとに1行。
  `src/core/messages.ts` のユニットテスト `test/unit/messages.test.ts` を先に足して赤を確認する
- [X] T031 [P] [US3] E2E `test/e2e/refresh-project-tasks/refresh-pull-request-states.test.ts` を作る。更新の時刻が同じで CI と承認だけが変わると
  札が変わること、全部取り直しでも読み直すこと、状態の取得だけを失敗させると「不明」(下書きの札は残る)、最終更新が進み、エラー行が1行出ること、
  マージされた、閉じられたものの札が消えること、版が古い控えで「まだ一度も更新していない」状態になり、更新で全部を取り直すことを確かめる
  (SC-003、SC-004、SC-006)。T020 もここで通す

**Checkpoint**: US1〜US3 が通る。MVP はここまで。

---

## Phase 6: User Story 4 - 札で絞り込み、札の順に並べる(Priority: P2)

**Goal**: 一覧の上の帯で札を選んで絞り込み、並びを「札の順」にできる。通信はしない。

**Independent Test**: 札の違う PR/MR、課題、マージ済み、閉じたものを用意し、札の選択で行の増減と数を、札の順で行の順を確かめる。

- [X] T032 [P] [US4] ユニットテスト `test/unit/sort.test.ts` と `test/property/sort.property.test.ts` に、札の順の並び(`topRank` の昇順、同じなら期限の順、
  さらに `id` の昇順、札なしは最後)と、期限の順(デフォルト)が変わらないことを足す。赤を確認する
- [X] T033 [US4] `src/core/sort.ts` に、札の順の並びを足す(T032 を通す。FR-020)
- [X] T034 [P] [US4] ユニットテスト `test/unit/webview-render.test.ts` と `test/unit/view-state.test.ts` に、一覧の上の帯に札9つのボタン(`aria-pressed`、
  横に `tag-count`)と並びの選択(期限の順、札の順)が出ること、ガントでは DOM に出ないこと、サービスの印との AND、札どうしの OR、何も選ばなければ全部、
  課題とマージ済みと閉じたものが隠れること、札の数がサービスの印で見えているタスクだけを数え札の選択で変わらないこと、0 件の札も選べること、
  結果が 0 件のとき行が出ないこと、パネルを開き直すと絞り込みなし、期限の順に戻ること、絞り込みと並びで `postMessage` を送らないことを足す。赤を確認する
- [X] T035 [US4] `src/webview/render.ts` と `src/webview/main.ts` に、`selectedTags`、`sortMode`、札の絞り込みの帯、並びの選択を足す。変数は
  Webview の中だけで保存しない。`tags.ts` の関数だけを使う(T034 を通す。FR-019〜FR-021。[contracts/pr-status-ui.md](contracts/pr-status-ui.md))
- [X] T036 [P] [US4] E2E `test/e2e/switch-task-view/filter-and-sort-by-pull-request-states.test.ts` を作る。
  札の OR、サービスの印との AND、件数、0 件の札、
  札の順、札を押しても何も起きないこと、ガントで帯に操作が出ないこと、通信0回を確かめる(SC-005、SC-007)

**Checkpoint**: US4 が単独で確かめられる。

---

## Phase 7: User Story 5 - ガントの枝の行にも同じアイコンと札を付ける(Priority: P3)

**Goal**: 004-pr-branches の枝の行(main に入り済み)に、同じ札を付ける。アイコンは枝の行に出し済み。この機能で枝の行を足さない(FR-018)。

**Independent Test**: ガントの枝の行に、一覧と同じアイコンと札が出る。

- [X] T037 004 の枝の行が取り込んだコードにあることを確かめた(`src/webview/render.ts` の `branchRow`、`src/core/branches.ts`、`.branch-badges` の置き場所)
- [X] T038 [P] [US5] ユニットテスト `test/unit/webview-render.test.ts` に、枝の行の `.branch-badges` に一覧と同じ札が同じ文字と色で出ることを足す
  (アイコンと、札の置き場所が空であることは済み)。赤を確認する
- [X] T039 [US5] `src/webview/render.ts` の `branchRow` の `.branch-badges` に、T019 の札を同じ関数で付ける(T038 を通す。FR-018)。
  E2E `test/e2e/switch-task-view/see-pull-request-states-at-a-glance.test.ts` に、US5 の受け入れシナリオを足す。
  `see-pull-requests-under-their-tasks.test.ts` の「札の置き場所が空」の確認は、札が出る形に直す

---

## Phase 8: Polish & Cross-Cutting Concerns

- [ ] T040 [P] README の権限の表を確かめる。本物の GitHub の fine-grained token で `statusCheckRollup` が読めるかを手動で確かめ、
  Commit statuses の Read-only が要るなら README の権限の表に足す(fine-grained の読み取りだけ。classic token の `repo` などは案内しない。
  FR-014、research R-06)。確かめられないときは、未確認と報告する
- [X] T041 [P] `stryker.conf.json` の範囲に `src/core/tags.ts` と状態の写し
  (`review-github.ts`、`review-gitlab.ts`)を入れる(plan Technical Context)
- [ ] T042 docs/品質.md の品質ゲートを順に動かす
  (`pnpm run format:check && pnpm run lint && pnpm run check:read-only && pnpm run typecheck`、`pnpm run test:coverage`、
  `pnpm run package`、`pnpm run test:e2e`)。合否は終了コードで決める。[quickstart.md](quickstart.md) の対応表のシナリオ3つがすべて通ることを確かめる。
  明るいテーマと暗いテーマの見え方(札が11pxで読め、アイコンが見える)は手動で確かめる
- [X] T043 `markdownlint-cli2` を `specs/005-pr-status-icons/` に通す(`product-model/` を変えていないので `pdd-kit lint` は不要)
- [ ] T044 機能の PR を出す前に、plan.md の Design Feedback の設計の PR(#35、#36、#38 と、未作成の1行の PR)が
  すべて main にマージされていることを `gh pr view` で確かめる。main が進んでいれば取り込む。未マージなら止めて人に聞く
- [X] T045 PR を出す前に `pdd-verify` で製品モデルと実装を突き合わせる(AGENTS.md)。食い違いは止めて人に聞く

---

## Dependencies & Execution Order

- Setup(T001、T002)→ Foundational(T003〜T012)→ ストーリー。T001 は済み。
- Foundational の中: T004 は T003 のあと、T007 は T006 のあと、T011 は T010 のあと。T005 は T004 のあと。
- US1(T013〜T017)、US2(T018〜T020)の描画は、Foundational のあとに始められる。US2 の T020 は US3 の読み取りが入ってから通す。
- US3(T021〜T031)は T004、T011、T012 に依存する。T028 は T022、T024、T026 のあと。T030 は T028 のあと。
- US4(T032〜T036)は T004 と US2 の描画(T019)に依存する。
- US5(T038、T039)は T019 に依存する。最後に置く。
- Polish は、すべてのストーリーのあと。T044 は PR を出す前。
- 各ストーリーは、テストを書いて赤を確認してから実装する。

### Parallel Opportunities

- Foundational: T003、T006、T008、T010、T012(別のファイル)。T005 は T004 のあと。
- US1 の T013、T014(別のファイル)。
- US3 の T021、T023、T025、T027、T029(別のテスト)。T022、T024、T026 も別のファイルなので並行できる。
- US2 の T018 と US4 の T032、T034 は、`webview-render.test.ts` を共有する T034 と T018 を同時に編集しない。
- 同じファイルを触るもの(`src/webview/render.ts`: T015、T019、T035、T039)は、順番に行う。

## Implementation Strategy

1. MVP: Setup、Foundational、US1、US2、US3 まで。アイコンと札が出て、更新で読み直され、失敗しても課題が残る状態で止めて確かめる。
2. US4(絞り込みと札の順)を足す。
3. US5(枝の行の札)を最後に足す。
4. Polish で、品質ゲートと `pdd-verify` を通す。

- 製品のコードに、テストのための分岐は入れない。
