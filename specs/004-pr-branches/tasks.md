# Tasks: 課題の下の枝(pr-branches)

**Input**: [spec.md](spec.md)、[plan.md](plan.md)、[research.md](research.md)、[data-model.md](data-model.md)、
[contracts/cache-file.md](contracts/cache-file.md)、[contracts/comment-fetch.md](contracts/comment-fetch.md)、
[contracts/branch-ui.md](contracts/branch-ui.md)、[quickstart.md](quickstart.md)

**Tests**: 憲章 IV と plan に従い、参照、つながり、コメントの続きはユニットとプロパティ、画面はシナリオごとに E2E。
先に書いて、失敗を確かめてから実装する。製品のコードにテスト用の分岐は入れない。

**対象のシナリオ**: `switch-task-view/see-pull-requests-under-their-tasks`(US1-1〜6、US2-1、US2-2)、
`refresh-project-tasks/read-comments-in-batches`(US2-1、US2-3〜6)、`refetch-all-tasks/refetch-in-several-rounds`(US2-5)、
`switch-task-view/see-pull-request-states-at-a-glance`(アイコンと `branch-badges` の置き場所だけ。T020)、`switch-task-view/hide-a-service`(US1-6)、`switch-task-view/list-pull-requests-only`(US1-4、5)

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別ファイルで、未完了のタスクに依存しない
- 合否は終了コードで決める(`if 検査 >log 2>&1; then ...`)
- `product-model/`、`docs/`、constitution は書き換えない。食い違いを見つけたら止めて人に聞く

## Phase 1: Setup

- [x] T001 作業ブランチ `004-pr-branches` で、`specs/004-pr-branches/plan.md` の Design Feedback の全6行に設計の PR(#32、#33)が
      あることを確かめる。無ければ止めて人に聞く。あわせて、main の 005 の設計(`docs/画面構成.md` のアイコンと札、
      `docs/データ構造.md` の `review`、版 4)と、この仕様が食い違わないことを `spec.md` の FR-012、SC-001 で見る

---

## Phase 2: Foundational(すべてのストーリーの前提)

**Purpose**: 参照の取り出し、型、控えの版 4。US1 も US2 もこの上に作る(FR-001、FR-002、FR-009)

- [x] T002 [P] `test/unit/refs.test.ts` に例のテストを書き、失敗を確かめる: タスクのページの URL、同じ取得元の `#n` と `!n`、
      Backlog の課題キーの3つの書き方だけが参照になる。自分自身、重複、`&#39;` と URL の `#` 以降は除く。
      50件で打ち切る。10,000文字より後ろは読まない。GitLab のマージリクエストはブランチ名からも取る(FR-001、FR-002)
- [x] T003 [P] `test/property/refs.property.test.ts` に、どんな文字列でも結果が `id` の形か `backlog-key:` の形だけで、
      50件以内、重複なし、自分を含まない性質と、10,000文字を超えても先頭の10,000文字だけで決まる性質を書く(FR-001、FR-002)
- [x] T004 `src/core/types.ts` に、`Task.refs`、`Task.commentRefs`(どちらも文字列の配列、50件まで)、`SourceCache.commentsSince`
      (文字列か `null`)を足し、`Task.review`(この機能では `null` だけ)を足し、
      `CacheFile.version` を 4 にする(`docs/データ構造.md`。版 3 は参照、版 4 は `review`)。`TaskView` には `refs` と `commentRefs` を入れない
- [x] T005 `src/core/refs.ts` に `extractRefs(text, own)` を作る。先頭10,000文字を切り出し、入れ子のない3つの正規表現を順に当て、
      `new URL` でホストとパスを小文字にそろえて `id` の形に直す(research R-02)。T002、T003 が通る
- [x] T006 [P] `test/unit/cache.test.ts` に、版が 4 でない控え(版 3 以前を含む)、`refs` と `commentRefs` の要素が参照の形でない控え、
      `commentsSince` が文字列でも `null` でもない控えは使わず空から始めるテストと、版 4 の控えを書き出して読み戻せるテストを足し、
      失敗を確かめる(FR-009)
- [x] T007 `src/storage/cache.ts` を版 4 にし、`review` は `null` か欠けなら `null` として、`refs`、`commentRefs`、`commentsSince` を検査する。外れたら控え全体を使わない。
      `src/extension/refetch.ts` と `src/extension/refresh.ts` が型の変更で壊れる分は、値を空で渡す最小の直しにとどめる(T006 が通る)
- [x] T008 [P] `test/unit/merge.test.ts` と `test/property/merge-diff.property.test.ts` に、統合で `commentRefs` が `old` の値を
      引き継ぐテストと、`review` が `old` の値を引き継ぐテストと、新しい参照を後ろに足し重複を先に出た方に残して先頭の50件で切る統合のテスト(FR-003、FR-009)を足し、
      失敗を確かめる
- [x] T009 `src/core/merge.ts` に、`commentRefs` と `review` の引き継ぎと、コメントの参照を足す関数(先に出た順、重複なし、50件)を足す(T008 が通る)
- [x] T010 [P] 4つのアダプターのテスト(`test/unit/adapters/backlog.test.ts`、`github.test.ts`、`gitlab.test.ts`、
      `github-projects.test.ts`)に、取得したタスクの `refs` が題名と本文(GitLab のマージリクエストはブランチ名も)から
      作られているテストを足し、失敗を確かめる(FR-001)
- [x] T011 `src/adapters/backlog.ts`、`github.ts`、`github-projects.ts`、`gitlab.ts` で、`normalize` のあとに `extractRefs` を呼び、
      `refs` を持たせる。`commentRefs` は空で作る。通信は増やさない(T010 が通る)

**Checkpoint**: 既存のテストも通る(`pnpm run test:coverage`)

---

## Phase 3: User Story 1 - 課題の下に枝を見る (P1) 🎯 MVP

**Goal**: 題名と本文のつながりから、課題の下に枝の行を出す(FR-010〜FR-017)

**Independent Test**: 本文に課題の参照を書いた PR、書いていない PR、完了した PR を用意し、ガントで枝の有無と並びを見る。コメントは使わない

### Tests for User Story 1(先に書いて失敗を確かめる)

- [x] T012 [P] [US1] `test/unit/links.test.ts` に例のテストを書く: 課題と PR の組だけがつながる(課題どうし、PR どうしは
      つながらない)、強さは `refs` にあれば `body`、`commentRefs` にしかなければ `comment`、両方なら `body`。
      `backlog-key:` は `id` が `/{課題キー}` で終わる Backlog の課題が1つのときだけ当て、2つ以上ならつながない(FR-010、FR-011)
- [x] T013 [P] [US1] `test/property/links.property.test.ts` に、タスクの順番を入れ替えてもつながりが変わらない、
      どの PR と MR も枝に出る数がつながった課題の数と同じ、課題どうしと PR どうしでは枝ができない、の3つを書く(FR-010、FR-013、SC-002)
- [x] T014 [P] [US1] `test/unit/branches.test.ts` に、枝の行の決め方のテストを書く: 完了(`closed` が true)は出ない、
      同じ課題の下は `id` の昇順(`<` と `>` で比べる)、複数の課題の下に同じ PR が出る、課題が隠れたら枝も隠れ別の見える課題の下には出る、
      PR のサービスの印を外すと枝が隠れる、「ほかの PR と MR」の件数 n は見えているサービスのうち枝にならないものだけを数え、
      課題が0件の案件でも出る(FR-013、FR-014、FR-015)
- [x] T015 [P] [US1] `test/unit/messages.test.ts` と `test/unit/webview-render.test.ts` に、`state` が `links` を持ち `refs` を持たないテストと、
      jsdom の描画テストを足す: 枝の行 `gantt-branch` が課題の行のすぐ下に出て、左にサービスのアイコンと種類のアイコン(`git-pull-request`、
      それぞれ `title` と `aria-label` にサービスと種類の名前)と題名、右に棒の要素がない。題名の右に札の置き場所 `branch-badges` が
      あり、中は空で、ほかには何も入っていない。イナズマ線の点を持たない。
      005 の絞り込みと並べ替え(`switch-task-view/filter-and-sort-by-pull-request-states`)をしても、枝の行は影響を受けない。
      `branch-unlinked-note` が「ほかの PR と MR は一覧に出ています(n件)」で出る。題名や取得元の名前は `textContent` で入り、
      HTML として解釈されない(FR-012、FR-016、SC-001)
- [x] T016 [US1] `test/e2e/switch-task-view/see-pull-requests-under-their-tasks.test.ts` に、US1-1〜US1-6 の E2E を書く。
      ファイルは1つ、テストの名前はシナリオ id にし、中で複数の確認をする。偽の API(`test/fake-api/server.ts`)に、
      本文に課題の URL を書いた PR、完了した PR、つながらない PR、2つの課題につながる MR を足す。
      `test/e2e/support/fixture.ts` のやり方に従い、偽の API だけに接続する。`list-pull-requests-only` と `hide-a-service` の既存の E2E は
      通ったままにする

### Implementation for User Story 1

- [x] T017 [US1] `src/core/links.ts` に `buildLinks(tasks)` を作る。参照の索引を作ってから引き、タスク数に比例させる。
      組 `{ issueId, branchId, strength }` を返し、保存しない(T012、T013 が通る。FR-010、FR-011)
- [x] T018 [US1] `src/core/messages.ts` の `state` に `links`(絞る前の全部)を足し、
      `buildState`(`src/extension/panel.ts`)で `buildLinks` を呼ぶ。
      `refs` は送らない。API は呼ばない(FR-017)
- [x] T019 [US1] `src/core/branches.ts` に、絞り込みと一緒に枝の行と n を決める関数を作る(T014 が通る)
- [x] T020 [US1] `src/webview/render.ts` に、枝の行 `gantt-branch` と `branch-unlinked-note` を足す。ガントの行の数え方に枝の行を入れ、
      イナズマ線の縦の位置が枝の行も数えるようにする(003)。サービスと種類のアイコンの部品は、004 が作る(005 は実装前で、src に何もない。005 は、この部品を使う)。
      アイコン(`git-pull-request`、`issues`、GitHub と GitLab のロゴ。Backlog は文字)を `src/webview/` に作り、
      `docs/画面構成.md` と `docs/セキュリティ.md` の決まりに従って同梱する。題名の右に空の `branch-badges` を置く(`see-pull-request-states-at-a-glance`)。
      アイコンは枝の行だけに付け、課題の行とリストの行への適用は 005 の範囲(FR-012)。札は出さない(T015、T016 が通る)
- [x] T021 [US1] `webview/index.html` に、枝の行の字下げ、`branch-unlinked-note` の見た目を足す。外から読み込まない。
      アイコンの画像は `media/icons/` に同梱し、CSP の `img-src` は `webview.cspSource` だけにする(docs/セキュリティ.md)。
      Backlog はロゴを使わず文字で出す。GitHub のロゴは明るいテーマと暗いテーマで別版を使い、形も色も変えない(docs/画面構成.md)

**Checkpoint**: US1 だけで動く。コメントなし、題名と本文だけでつながる

---

## Phase 4: User Story 2 - コメントにしか書かれていないつながりも見る (P2)

**Goal**: 更新のたびに、取得元ごとにコメントをまとめて読み、つながりを補う(FR-003〜FR-008)

**Independent Test**: 参照がコメントにだけある PR を用意し、更新を押して枝と「コメントで言及」を見る。上限と失敗も試す

### Tests for User Story 2(先に書いて失敗を確かめる)

- [x] T022 [P] [US2] `test/unit/adapters/comments.test.ts` に、MSW で `fetchComments` のテストを書く: Backlog は課題へのコメントの活動、
      GitHub はリポジトリの課題と PR のコメント、GitLab は課題と MR のコメント(`system` のメモは読まない)をまとめて読む。
      GitHub の Projects は呼ばずに `{ refs: 空, next: since, status: "done" }` と同じ。20ページで `partial` と読んだところまでの `next`。
      429 と通信の失敗で `SourceFailure`。別のホストへのリダイレクトと、`https://` でない次のページはたどらない。トークンは取得元の
      `urlPrefix` にだけ送る。結果、控え、エラーの文にコメントの文が入らない(FR-004、FR-006〜FR-008、SC-003、SC-005、SC-007)
- [x] T023 [P] [US2] `test/property/comment-chunks.property.test.ts` に、何回に分けて読んでも `commentRefs` が1回で読んだときと同じである性質を書く
      (FR-003、FR-005、SC-004)
- [x] T024 [P] [US2] `test/unit/refresh.test.ts` に、課題が成功したあとだけコメントを読み、`commentRefs` と `commentsSince` を進めるテスト、
      コメントが失敗しても課題は新しくなり `commentsSince` と `commentRefs` は前のまま `comments: "failed"`、上限で `"partial"`、
      課題が失敗した取得元ではコメントを読まないテストを足す(FR-003、FR-006、FR-007、SC-006)
- [x] T025 [P] [US2] `test/unit/refetch.test.ts` に、全部取り直しの1回目が成功したときだけ `commentsSince` を `null`、`commentRefs` を空に戻して最初から読み、
      失敗したときは前のまま、2回目以降は続きから足す、最終回で課題を外しても残ったタスクの `commentRefs` は消さない、
      途中で止まっても `commentRefs` が空のまま画面に出ないテストを足す(FR-005)
- [x] T026 [P] [US2] `test/unit/webview-render.test.ts` に、強さが `comment` の枝に `branch-comment-note`(「コメントで言及」)が出て、
      `body` には出ないテストと、`partial` と `failed` の取得元ごとに `comment-status-note` が1行、取得元の名前を頭に付けた docs と同じ文で、エラーの欄とは別に出るテストを足す(FR-006、FR-007、FR-012)
- [x] T027 [US2] `test/e2e/refresh-project-tasks/read-comments-in-batches.test.ts` と
      `test/e2e/refetch-all-tasks/refetch-in-several-rounds.test.ts`(既存。US2-5 の確認を足す)に、US2-1〜US2-6 の E2E を書く。
      偽の API のコメントの呼び出しが取得元ごとにまとめた回数だけであること、コメントにだけ参照がある枝に「コメントで言及」が出ること、
      上限で案内が出てもう一度押すと続きから読むこと、失敗しても課題は新しくなること、控えにコメントの文がないことを確かめる。
      差し替えた偽の API の範囲を、テストの説明に書く

### Implementation for User Story 2

- [x] T028 [US2] `src/adapters/types.ts` に `CommentResult` を足し、
      `src/adapters/comments.ts` に `fetchComments(source, token, since)` の入口を作る。
      取得元の種類で振り分け、GitHub の Projects は呼ばない。文は返さず、`extractRefs` を呼んで文を捨てる(R-04)
- [x] T029 [P] [US2] `src/adapters/backlog.ts` に、課題へのコメントの活動の取得を足す。続きの位置は docs/外部API.md の「最後に読んだ活動の ID」。
      `minId` が含むかどうかは公式の記述を調べて決め、結果は research.md の表(R-03)だけに書く。docs に戻す内容があれば人に聞く
- [x] T030 [P] [US2] `src/adapters/github.ts` に、リポジトリの課題と PR のコメントの取得を足す(`since`)。`PAGE_LIMIT` を課題のページと別に数える
- [x] T031 [P] [US2] `src/adapters/gitlab.ts` に、課題と MR の2系列の GraphQL の問い合わせを足す(`UPDATED_ASC`、`system` のメモを除く、
      ページの上限は2系列で合わせて数え課題を先に読む)。上限で止まったときの続きの位置は、止まった側の最後の `updatedAt`
      (両方なら古い方)。1回の問い合わせの件数と `notes` の読む上限は、`docs/外部API.md` の決まりに従う。決まりが無いか
      複雑度の上限を超えるときは止めて人に聞く(R-07)
- [x] T032 [US2] `src/extension/refresh.ts` で、課題を取り終えた取得元ごとに `fetchComments` を呼び、`commentRefs` に足し、`commentsSince` を進める。
      失敗しても課題は残す。`partial` と `failed` はメモリの中の `SourceStatus.comments` に持ち、控えに入れない(T024 が通る。R-05)
- [x] T033 [US2] `src/extension/refetch.ts` で、1回目は成功したときだけ空に戻して最初から読み、失敗なら前のまま。2回目以降は続きから足す。
      コメントが指す課題がまだ控えにないときは、その参照を足さない(R-06)(T025 が通る)
- [x] T034 [US2] `src/core/messages.ts` に `sources[].comments` を足し、`src/webview/render.ts` に `branch-comment-note` と
      `comment-status-note` を足す。取得元ごとに1行、`partial` も `failed` も、同じ文「{取得元の名前}: コメントを取りきれていません。
      もう一度更新を押すと、続きから読みます」。`textContent` で入れる(T026、T027 が通る)

**Checkpoint**: US1 と US2 がどちらも動く

---

## Phase 5: Polish と品質ゲート

- [x] T035 [P] `stryker.config.json` の `mutate` に `src/core/refs.ts`、`src/core/links.ts`、`src/core/branches.ts` を足し、
      `pnpm run test:mutation` を実行して、生き残った変異を確かめる(テストの足りない所を直す)。重ければ人に知らせる
- [x] T036 [P] 受け入れシナリオ(US1-1〜6、US2-1〜6)のそれぞれに、対応するテストがあることを `quickstart.md` の表と見比べる。足りなければ足す(SC-008)
- [x] T037 `pnpm run check:read-only` で、足した呼び出しが GET と GitLab の GraphQL の問い合わせだけであることを確かめる(憲章 II)
- [x] T038 品質ゲートを通す。`pnpm run format:check`、`pnpm run lint`、`pnpm run check:read-only`、`pnpm run typecheck`、
      `pnpm run test:coverage`、`pnpm run package`、`pnpm run test:e2e` と、Markdown は `npm run -s lint:md`。
      合否は終了コードで決める([quickstart.md](quickstart.md)、[docs/品質.md](../../docs/品質.md#品質ゲート))
- [x] T039 `git status --short` で、想定外の生成物が残っていないことを確かめる。作った一時ファイルは消す
- [ ] T040 PR を出す前に `pdd-verify` で、製品モデルのシナリオ `see-pull-requests-under-their-tasks` と `read-comments-in-batches` と実装を突き合わせる。
      食い違いは止めて人に聞く(`product-model/` は書き換えない)

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 → Phase 3(US1)→ Phase 4(US2)→ Phase 5
- T005 は T002、T003、T004 の後。T007 は T004、T006 の後。T009 は T004、T008 の後。T011 は T005、T010 の後
- T017 は T012、T013、T004 の後。T018 は T017 の後。T019 は T014 の後。T020 は T015、T016、T018、T019 の後。T021 は T020 の後
- T028 は T004、T005 の後。T029〜T031 は T022、T028 の後(別ファイルなので並べられる)。T032 は T024、T028〜T031、T009 の後。
  T033 は T025、T032 の後(同じ流れ)。T034 は T026、T027、T032 の後
- US2 は US1 の枝の行に「コメントで言及」を足すので、US1 の後に行う
- `render.ts`、`messages.ts`、`refresh.ts`、`webview-render.test.ts` は US1 と US2 で同じファイルなので、並べずに順番に行う

### Parallel Opportunities

- T002、T003、T006、T008、T010 は別ファイルで並べられる
- T012〜T015 は別ファイルで並べられる(T016 は偽の API とパネルの準備を使うので、先に単独で書く)
- T022〜T026 は別ファイルで並べられる(T027 は先に単独で書く)
- T029、T030、T031 は別のアダプターなので並べられる
- T035、T036 は並べられる

## Implementation Strategy

### MVP First

1. Phase 1〜2: 参照の取り出し、型、控えの版 4
2. Phase 3(US1): つながりと枝の描画、E2E。ここで止めて確かめる
3. Phase 4(US2): コメントの取得と続き、案内を足す
4. Phase 5: 変異テスト、品質ゲート、`pdd-verify`

### 注意

- 版は 4 に決める(`docs/データ構造.md`。版 3 が参照、版 4 が `review`)。004 は参照と `review` の枠(常に `null`)を版 4 で入れ、
  005 は版を上げずに `review` の値と検査を足す。旧い版の控えを捨てたときの案内は出さない(spec のエッジケース)
- アイコンの部品は 004 が作り、005 が使う。実装の順は 004 の次に 005
- 状態の札(下書き、承認、CI、競合)は 005 の範囲。この機能では出さない
- コミットは人の指示があったときだけ
