# Tasks: Backlog の CSV の取得元(backlog-csv-source)

**Input**: [plan.md](plan.md)、[spec.md](spec.md)、[data-model.md](data-model.md)、[research.md](research.md)、
[contracts/csv-source.md](contracts/csv-source.md)、[quickstart.md](quickstart.md)

**Tests**: テストを作る。constitution の原則 IV と [docs/品質.md](../../docs/品質.md) が求める。変換、文字の形、行の飛ばし方、
場所の決めはユニットとプロパティ。製品の記述のシナリオ(`refresh-project-tasks/refresh-from-a-backlog-csv`)は E2E を1つ。
スクリプトや文書の中身を読むテストは作らない。テストの CSV は、作り物の値だけで作る(FR-018)。

**Organization**: ユーザーストーリーごとに分ける。型と決まりの正本は [docs/](../../docs/README.md)。ここでは繰り返さない。
US2 は US1 の読み込みが使う純粋な部品(文字の形、行の変換)を作るので、US1 より先に置く(どちらも P1)。

**Gate**: 設計 PR #53 はマージ済み。設計 PR #56 は spec.md の Design Feedback 5行(DF-1〜DF-5)を引き受ける。
plan.md の Design Feedback のうち、`csv-parse` の追加とエラーの種類の文の2行も、設計 PR #56 に入れた。空の `更新日` の行は、設計 PR #57 で決まった(飛ばす)。
実装中に `docs/`、constitution は書き換えない。食い違いを見つけたら止めて人に聞く。
製品のコードに、テストのための分岐は入れない。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別のファイルで、未完了のタスクに依存しないので並行できる
- **[Story]**: US1〜US4(spec.md のユーザーストーリー)

## Phase 1: Setup

- [ ] T001 `pnpm install --frozen-lockfile` が終了コード0で通ることを確かめ、`test/fixtures/csv/` を作る(plan Project Structure)
- [ ] T002 `package.json` の `dependencies` に `csv-parse` を、版 7.0.3 に固定して足し
  (docs/技術スタック.md と一致することを確かめ)、`pnpm-lock.yaml` を更新する(research R-02)。
  あわせて `contributes.configuration` の `taskMultiTracker.projects` の `sources` の項目に、`csv`(文字列)を足す。
  前提: `docs/技術スタック.md` の依存の行を足す設計 PR が出ていること(Gate)

---

## Phase 2: Foundational(すべてのストーリーの前提)

**⚠ CRITICAL**: このフェーズが終わるまで、ストーリーの作業を始めない。

- [ ] T003 [P] ユニットテスト `test/unit/errors.test.ts` に、`csvUnreadable`(「{名前}: CSV を読めません」)、
  `csvShape`(「{名前}: CSV の形が違います」)、飛ばした行あり(「{名前}: CSV の {n} 行を飛ばしました」。docs/全体構成.md と同じ文)の文を足す。
  文にパス、値、`errno` の文が入らないこと(FR-012)。赤を確認する
- [ ] T004 `src/core/errors.ts` の `SourceErrorKind` に `csvUnreadable`、`csvShape` を足し、T003 の文を作る(T003 を通す。data-model.md)
- [ ] T005 [P] ユニットテスト `test/unit/usage-line.test.ts` に、CSV 用の行「{取得元の名前}: CSV を読みました({n} 件)」を足す。
  ファイルの場所が入らないこと、読めなかったときは行がないこと(FR-016)。赤を確認する
- [ ] T006 `src/core/usage-line.ts` に CSV 用の形を足す(T005 を通す。006 の `formatUsageLine` の流れに乗せる)
- [ ] T007 [P] `src/core/types.ts` と `src/adapters/types.ts` に、`ResolvedSource.csv?: string`(絶対パス)と、
  CSV の取得結果の型(`FetchResult` に `skipped`、`fileCount`、更新時刻を足したもの)を足す(data-model.md)。
  パスは通知、ログ、控え、画面に出さない型の置き場にする(FR-012)
- [ ] T008 [P] 作り物の値だけの CSV を `test/fixtures/csv/` に作る(FR-018)。同じ中身を、UTF-8 BOM あり、UTF-8 BOM なし、Shift_JIS の3つの文字の形、
  LF と CRLF の2つの区切りで作る(3 × 2)。コメント列(`コメント1`〜)の数が課題ごとに違うもの、`状態ID` が 4 の行、
  担当者が空の行、`開始日`、`期限日` が空の行、値の中の文字の `\n` の行を含める。
  実物の件名、人名、ホスト、キーは写さない。Shift_JIS は、`iconv` などで変換して作る(中身は作り物)

**Checkpoint**: エラーの種類、呼び出し数の行、型、テスト用の CSV がそろった。

---

## Phase 3: User Story 2 - 書き出した CSV の形をそのまま読む(Priority: P1)

**Goal**: UTF-8(BOM つき、なし)、Shift_JIS、LF、CRLF のどれでも、同じ課題になる。列が docs の対応表のとおりに課題になる。

**Independent Test**: 同じ中身の6通りのファイルから、同じ課題が出る(SC-002)。

- [ ] T009 [P] [US2] ユニットテスト `test/unit/backlog-csv.test.ts` を書く。`decodeCsv`(UTF-8 の BOM あり・なし、UTF-8 で読めなければ Shift_JIS、
  BOM が値に入らない、どちらでも意味のない文字、0バイトと BOM だけ)、`rowToTask` と `parseBacklogCsv` の列の対応
  ([docs/外部API.md](../../docs/外部API.md#backlog-の-csv) の表。`id` は `backlog:{ホスト}/{キー}`、`url` は `https://{ホスト}/view/{キー}`、
  `状態ID` が 4 のとき `closed`、空の `担当者` は担当者なし、`YYYY/MM/DD` を `YYYY-MM-DD` にし空は null、
  `review` は null)、値の中の文字の `\n` を改行に戻すこと(FR-005、FR-007。受け入れシナリオ US2-1〜5)。赤を確認する
- [ ] T010 [US2] `src/core/backlog-csv.ts` に `decodeCsv(bytes)`(`TextDecoder("utf-8", { fatal: true })`、失敗したら `TextDecoder("shift_jis")`、
  先頭の BOM を外す)、`rowToTask(row, source)`、`parseBacklogCsv(text, source)` の変換部分を書く。
  行の切り分けは `csv-parse` の同期版で、列の名前の `キー`、`件名`、`状態ID`、`状態`、`担当者`、`開始日`、`期限日`、`更新日` を引く
  (T009 を通す。FR-005、FR-007。純粋な関数にし、`node:fs` を使わない)
- [ ] T011 [P] [US2] ユニットテスト `test/unit/backlog-csv.test.ts` に、参照の取り出しを足す。`件名`、`詳細`、`コメント1`〜`コメント200` から
  `extractRefs` で参照を取り出し、件名と詳細は `refs`、コメントは `commentRefs` に入れること。入力は文頭 10,000 文字まで、
  参照は1課題50件まで、201列目以降は読まないこと(FR-008。この制限は境界の値でテストする)。
  コメントの文が `Task` のどこにも残らないこと(US2-6)。赤を確認する
- [ ] T012 [US2] `src/core/backlog-csv.ts` に参照の取り出しを足す(T011 を通す。`src/core/refs.ts` の `extractRefs` を使う。FR-008)
- [ ] T013 [P] [US2] プロパティテスト `test/property/backlog-csv.property.test.ts` を書く。同じ中身を、3つの文字の形と2つの区切りの
  どの組み合わせで書いても、同じ `tasks` になること(SC-002)。日本語を含む任意の値で、`decodeCsv` の結果が元の文字列に戻ること。
  T010 のあとに通す

**Checkpoint**: 純粋な部品で、CSV の中身から課題が作れる。

---

## Phase 4: User Story 1 - CSV で更新する(Priority: P1)

**Goal**: `csv` を書いた取得元は、Backlog へ通信せず、トークンなしで、更新と全部取り直すのどちらでもファイルの中身に置き換わる。

**Independent Test**: 作り物の CSV を置き、`csv` の取得元で更新を押す。偽の API が0回しか呼ばれず、課題が CSV の件数になる。

- [ ] T014 [P] [US1] ユニットテスト `test/unit/settings.test.ts` に、`parseSource` が `csv` を持つ Backlog の取得元を `ResolvedSource.csv`(絶対パス)に直し、
  `credentials` も環境変数も要らないことを足す。Backlog の URL の形(`https://<スペース>/projects/<キー>`)だけで判定すること
  (FR-002、FR-015、Q4。受け入れシナリオ US1-3)。赤を確認する
- [ ] T015 [US1] `src/config/settings.ts` の `parseSource` に、`csv` の読み取りと `ResolvedSource.csv` を足す(T014 を通す。
  場所の検査は T030 で足す。設定の `taskMultiTracker.projects` の型は [docs/データ構造.md](../../docs/データ構造.md#taskmultitrackerprojects) に従う)
- [ ] T016 [P] [US1] ユニットテスト `test/unit/backlog-csv-adapter.test.ts` を書く。
  `fetchBacklogCsv` が、`FetchResult`(`complete: true`、`next: null`)と
  ファイルの更新時刻(`fetchedAt` に使う ISO 8601)と `fileCount` を返すこと(FR-003、FR-004、FR-016)。一時フォルダーの中の作り物の CSV を使い、
  ファイルの書き込み、移動、削除をしないこと。赤を確認する
- [ ] T017 [US1] `src/adapters/backlog-csv.ts` に `fetchBacklogCsv(source)` を書く。`readFile` で読み、`fstat` の `mtime` を
  `fetchedAt` にし、
  `decodeCsv` と `parseBacklogCsv` につなぐ(T016 を通す。種類の検査と大きさの打ち切りは T024 で足す。[contracts/csv-source.md](contracts/csv-source.md))
- [ ] T018 [P] [US1] ユニットテスト `test/unit/refresh.test.ts` と `test/unit/refetch.test.ts` に、`source.csv` がある取得元で、
  トークンの確認、送り先の確認、通信の層、`CallMeter` を通らないこと、環境変数がなくても環境変数の通知が出ないこと、
  更新と全部取り直すのどちらでも読み直して丸ごと置き換え、CSV にない課題が外れ、`fetchedAt` がファイルの更新時刻になり、
  PR と MR の状態の取得とコメントのまとめ読みが呼ばれないことを足す(FR-001〜FR-004、FR-016。US1-1〜5。テストの名前は
  `refresh-project-tasks/refresh-from-a-backlog-csv` と `refetch-all-tasks/refetch-every-task`)。赤を確認する
- [ ] T019 [US1] `src/adapters/index.ts` で、`source.csv` があれば `fetchBacklogCsv` を選ぶ。`src/extension/refresh.ts` と
  `src/extension/refetch.ts` で、`source.csv` があれば `lookupToken` と `confirmBeforeSend` を飛ばす(T018 を通す。
  続きの位置を持たず、複数回の取り直しの対象にならない。FR-001、FR-002、FR-003)
- [ ] T020 [US1] `src/extension/refresh.ts` が、呼び出し数の行の出力チャネルに「CSV を読みました(n 件)」を出すようにする
  (T006 を使う。ファイルの場所は出さない。FR-016。US1-6)
- [ ] T021 [US1] E2E `test/e2e/refresh-project-tasks/refresh-from-a-backlog-csv.test.ts` に、US1 の6つの受け入れシナリオを書く
  (偽の API の呼び出しが0回、課題が CSV の件数、CSV にない課題が外れる、環境変数なしでも通知が出ない、更新と全部取り直す、更新時刻、
  呼び出し数の行)。更新と全部取り直すのテストの名前は `refetch-all-tasks/refetch-every-task` も拾えるようにする。CSV は `test/fixtures/csv/` の作り物だけ。先に赤を確認する。
  `src/webview/render.ts` が値を `textContent` で出すことも確かめる(FR-017)。実行は `pnpm test:e2e`

**Checkpoint**: US1 と US2 だけで、CSV から更新できる。MVP の範囲はここまで。

---

## Phase 5: User Story 3 - 読めないときは前回のまま残し、どれかが分かる(Priority: P1)

**Goal**: ファイルがない、列が足りない、大きすぎる、通常のファイルでないとき、その取得元だけ前回のままになり、通知に取得元の名前が出る。

**Independent Test**: US3 の11の受け入れシナリオの CSV を置き、前回の課題が残り、通知にファイルの中身と場所が出ない。

- [ ] T022 [P] [US3] ユニットテスト `test/unit/backlog-csv.test.ts` に、飛ばす行を足す(FR-009、FR-010)。`キー` が空か `^{キー}-[0-9]+$` に合わない
  (`PROJ-1/../x`、`PROJ-1?a=b`、別のプロジェクトのキー)、`件名` が空、`状態ID` が整数でない、`更新日` が空か `YYYY/MM/DD HH:MM` でない
  (空の `更新日` の行は飛ばす。docs/外部API.md)、
  `開始日` か `期限日` が空でないのに `YYYY/MM/DD` でない行は飛ばし、飛ばした数だけを返すこと。空の日付は null にすること。
  同じ `キー` が2行なら `更新日` が新しい方を使い、外れた古い方は飛ばした数に数えないこと。
  データ行が0件なら `tasks: []`、1行目の列が足りないか使う行が0件なら形の違いになること(FR-006、FR-011)。
  データ行が10,000件ちょうどは読め、10,001件は形でなく読めない扱いになること(引用符の中の改行は1件の中)。赤を確認する
- [ ] T023 [US3] `src/core/backlog-csv.ts` に、飛ばす行、重複の統合、形の違い、データ行数の上限を足す(T022 を通す。
  `更新日` は PC の時差の時刻として読み、並べ替えと統合の向きにだけ使う)
- [ ] T024 [P] [US3] ユニットテスト `test/unit/backlog-csv-adapter.test.ts` に、読み込みの約束を足す(FR-011、FR-013)。
  ファイルがない、通常のファイルでない(名前付きパイプ、シンボリックリンク、フォルダー)、10 MB ちょうどは読める、10 MB を超えたら `csvUnreadable`、
  読んでいる間に 10 MB を超えて大きくなったときは打ち切ること。例外のメッセージにパス、値、`errno` の文が入らないこと(FR-012)。赤を確認する
- [ ] T025 [US3] `src/adapters/backlog-csv.ts` に、`lstat` で通常のファイルかの検査、10 MB + 1 バイトまでの読み込み、開いたファイルの `fstat` の再検査を足す。
  失敗は `SourceFailure`(`csvUnreadable`、`csvShape`)にし、データ行の数の上限(T023)も `csvUnreadable` にする(T024 を通す)
- [ ] T026 [P] [US3] ユニットテスト `test/unit/refresh.test.ts` に、`csvUnreadable` と `csvShape` のとき、その取得元の課題と `fetchedAt` が
  前回のままで、通知に取得元の名前と文だけが出ること、飛ばした行があれば読めた課題で置き換えて「{名前}: CSV の n 行を飛ばしました」を出すこと、
  1つの案件に `csv` の取得元と API の取得元があるとき、API の取得元は取れることを足す(US3-1、2、4、11)。赤を確認する
- [ ] T027 [US3] `src/extension/refresh.ts` と `src/extension/refetch.ts` で、T026 のとおりに結果を控えと通知に反映する(T026 を通す。
  PR と MR の札は「不明」にしない。`cache.json` は版 4 のまま変えない)
- [ ] T028 [US3] E2E `test/e2e/refresh-project-tasks/refresh-from-a-backlog-csv.test.ts` に、US3 の11の受け入れシナリオを足す
  (ファイルがない、列が足りない、10 MB 超、データ行 10,001 件と 10,000 件、飛ばす行、別のプロジェクトのキー、重複、データ行0件、全行が別のプロジェクト、
  名前付きパイプ、API と CSV が混ざる案件)。通知とログにファイルの中身と場所が出ないことも確かめる(SC-004)。先に赤を確認する。
  10 MB と 10,001 件のファイルは、テストの中で一時フォルダーに作る(リポジトリに置かない)

**Checkpoint**: 読めないときも、前回のタスクは失われない。

---

## Phase 6: User Story 4 - CSV の場所を安全に決める(Priority: P2)

**Goal**: 設定に書いた1つのファイルだけを、決めた場所の形のときだけ読む。

**Independent Test**: `.csv` でない場所、`.CSV`、`~/`、相対パス、ワークスペースの外、制限モードを `csv` に書いて確かめる。

- [ ] T029 [P] [US4] ユニットテスト `test/unit/settings.test.ts` に、`csv` の場所の決めを足す(FR-013、FR-014、FR-015)。
  末尾が `.csv` でない(大文字小文字を問わない。`.CSV` は読める)、`~/` はホームからの場所、ワークスペースの設定の相対パスはワークスペースのフォルダーからの場所、
  `../` などで解決後にワークスペースの外になるもの、ユーザー設定の相対パス、Backlog 以外の URL に `csv` を書いたものは、
  `issues` に載せてその案件を出さないこと。絶対パスと `~/` は、ワークスペースの設定でも使えること(Q5)。赤を確認する
- [ ] T030 [US4] `src/config/settings.ts` に、T029 の検査と場所の解決を足す(T029 を通す。形の違いは既存の `issues` に載せ、案件を出さない。
  通知にパスを入れず、案件の名前と何が違うかだけを出す。FR-012)
- [ ] T031 [P] [US4] プロパティテスト `test/property/settings.property.test.ts` に、任意の相対パスの値で、解決後にワークスペースの外になるものは
  `csv` として使われないことを足す。T030 のあとに通す
- [ ] T032 [US4] 制限モードで、ワークスペースの設定の `csv` を使わず、ファイルを読まないことを、既存の設定の読み分け(007)のとおりに確かめる。
  ユニットテスト `test/unit/settings.test.ts` に足して赤を確認し、通す(FR-014。US4-5)
- [ ] T033 [US4] E2E `test/e2e/refresh-project-tasks/refresh-from-a-backlog-csv.test.ts` と `test/e2e/guards/` に、US4 の8つの受け入れシナリオを足す
  (`.csv` でない、`.CSV`、`~/`、ワークスペースの相対パス、制限モード、Backlog 以外の URL、ワークスペースの外、ユーザー設定の相対パス)。
  制限モードは `node test/e2e/run.mjs untrusted` の組に入れる。先に赤を確認する

**Checkpoint**: すべてのストーリーが動く。

---

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T034 [P] `stryker.config.*` のミューテーションの範囲に `src/core/backlog-csv.ts` が入っていることを確かめ、
  `pnpm test:mutation` が基準点を超えることを確かめる(plan Testing)
- [ ] T035 [P] `README.md` の「案件の設定」に、`csv` の書き方、API キーを渡さずに読めること、文字の形、ファイルの場所の決め、読めないときの動きを、
  利用者の言葉で書く(FR-019。開発者向けの内容は書かない)。`npm run lint:md` 相当の `pnpm lint:md` を通す
- [ ] T036 [docs/品質.md](../../docs/品質.md) の品質ゲート13項目をすべて通す。`pnpm run format:check`、`pnpm run lint`、`pnpm run check:read-only`、
  `pnpm run typecheck`、markdownlint-cli2、
  `pnpm run test:coverage`、
  `pnpm run test:mutation`、`pnpm run package`、
  `pnpm run test:e2e`、gitleaks、actionlint、OSV-Scanner(`csv-parse` が対象に入る)。
  CodeQL は CI で動く。判定は終了コードで行う([quickstart.md](quickstart.md))
- [ ] T037 受け入れシナリオ31件(US1 6、US2 6、US3 11、US4 8)のそれぞれに自動の動作確認が1つ以上あることを、テストの名前と突き合わせて確かめる(SC-005)。
  テストの CSV に実物の中身がないことも確かめる(SC-006)
- [ ] T038 利用者が自分の本物の CSV を決めた場所に置き、更新を押して、課題が出ることを手で確かめる([quickstart.md](quickstart.md))。
  結果にファイルの中身を書かない。この確認は利用者の手を待つ
- [ ] T039 製品の記述との対応は、各要件にシナリオの id のリンクがあることだけを、人のレビューで確かめる([docs/品質.md](../../docs/品質.md))

---

## Gate の確認

- spec.md の DF-1〜DF-5: 設計 PR #56(merged)。マージを機能 PR のマージの前に済ませる
- plan.md の `csv-parse`、エラーの種類の文の2行: 設計 PR #56(merged)。製品の記述の更新時刻は変更不要
- plan.md の空の `更新日` の行: 設計 PR #57(merged)。飛ばす
- 設計 PR のマージ後に `/speckit.analyze` をもう一度動かす

## Dependencies & Execution Order

- Setup(T001〜T002)→ Foundational(T003〜T008)→ ストーリー → Polish。T002 は設計 PR(`csv-parse`)の合意が前提。
- US2(T009〜T013)→ US1(T014〜T021)。US1 の読み込みは US2 の純粋な部品を使う。
- US3(T022〜T028)は US1 の読み込みと通知の流れの上に足す。T023 は US2 の T010 のあと。T025 は T017 のあと。
- US4(T029〜T033)は US1 の T015 のあと。US3 とは別のファイルが中心なので、並行できる。
- Polish は、すべてのストーリーのあと。T039 は PR を出す前。
- 同じファイル(`src/core/backlog-csv.ts`、`src/config/settings.ts`、`test/unit/backlog-csv.test.ts`)を触るタスクは、順番に行う。

## Parallel Examples

- Foundational: T003、T005、T007、T008 は別のファイルなので並行できる
- US2: T009 と T011 は同じファイルなので順番に。T013 は T010 のあとに T012 と並行できる
- US3 と US4: T022〜T028 と T029〜T033 は、別のファイルが中心なので並行できる

## Implementation Strategy

1. MVP は US2 + US1(T001〜T021)。作り物の CSV から更新でき、偽の API が0回しか呼ばれない。
2. 次に US3(読めないときも前回を失わない)。US4(場所の決め)は、US1 の `csv` の読み取りを足したあと、いつでも足せる。
3. Polish で、品質ゲートを通す。T038 は利用者の手が要る。
