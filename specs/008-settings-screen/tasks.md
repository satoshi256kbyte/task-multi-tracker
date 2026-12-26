# Tasks: 設定の画面(settings-screen)

**Input**: [plan.md](plan.md)、[spec.md](spec.md)、[data-model.md](data-model.md)、[research.md](research.md)、
[contracts/settings-ui.md](contracts/settings-ui.md)、[quickstart.md](quickstart.md)

**Tests**: テストを作る。constitution の原則 IV と [docs/品質.md](../../docs/品質.md) が求める。ビジネスロジック(保存の検査、変換、
`SettingsController`)はユニットとプロパティ、画面の描画は jsdom、製品モデルのシナリオ8つ(`edit-settings/`)は E2E を1つずつ(名前はシナリオの id にそろえる。SC-007)。
スクリプトや文書の中身を読むテストは作らない。

**Organization**: ユーザーストーリーごとに分ける。型と決まりの正本は [docs/](../../docs/README.md)。ここでは繰り返さない。

**Gate**: plan.md と spec.md の Design Feedback の全行は、設計 PR #49、#51、#54 でマージ済み。
実装中に `product-model/`、`docs/`、constitution は書き換えない。食い違いを見つけたら止めて人に聞く。
製品のコードに、テストのための分岐は入れない。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別のファイルで、未完了のタスクに依存しないので並行できる
- **[Story]**: US1〜US6(spec.md のユーザーストーリー)

## Phase 1: Setup

- [X] T001 007-project-tokens の実装が main に入っていることを確かめる(`key` の検査の関数、ワークスペースの設定を読む処理、
  `contributes.configuration` の `scope: window`)。入っていなければ止めて人に聞く。この機能で別実装を作らない
  (research R-07)。あわせて `pnpm install --frozen-lockfile` が終了コード0で通ることを確かめる。実行時の依存は足さない

---

## Phase 2: Foundational(すべてのストーリーの前提)

**⚠ CRITICAL**: このフェーズが終わるまで、ストーリーの作業を始めない。

- [X] T002 [P] ユニットテスト `test/unit/settings-messages.test.ts` を書く。`parseSettingsMessage` が、`ready`、
  `load`、`save`、`draft` の形だけ通し、
  知らない種類、環境変数の名前を含む知らないメッセージ、`target` が `global` と `workspace` 以外、上限超え(各表1,000行、1行の取得元と表記1,000個、
  文字列4,096文字。FR-016、FR-028、research R-06)は `null` にすること。赤を確認する
- [X] T003 `src/core/settings-messages.ts` に、メッセージの型(`SettingsDraft`、`ProjectRow`、`SourceRow`、
  `CredentialRow`、`MemberRow`、
  `SettingsIssue` と違いの種類の id、`settings`、`saveResult`)と `parseSettingsMessage` を書く(T002 を通す。data-model.md)
- [X] T004 [P] ユニットテスト `test/unit/token-names.test.ts` を書く。`tokenEnvNames(credentials, projects)` が、
  割り当ての `tokenEnv` と、
  キーのある案件ごとの `<tokenEnv>_<キー>` だけを返し、重複しないこと。赤を確認する
- [X] T005 `src/core/token-names.ts` に `tokenEnvNames` を書く(T004 を通す。純粋関数。FR-014、research R-08、R-10)
- [X] T006 [P] ユニットテスト `test/unit/env.test.ts` に `hasValue(name, env)` を足す。値があれば真、未設定と空文字は偽。
  例外の文に値が入らないこと(FR-013)。赤を確認する
- [X] T007 `src/config/env.ts` に `hasValue` を足す(T006 を通す。`process.env` を読む唯一の場所のまま。値を変数に残さない)
- [X] T008 [P] ユニットテスト `test/unit/settings-draft.test.ts` に、`validateDraft` の表を書く。data-model.md
  の違いの種類 `shape`、`name-length`、
  `name-duplicate`、`key-format`、`key-duplicate`、`sources-empty`、`url-shape`、`service-required`、
  `service-unknown`、`prefix-format`、
  `prefix-duplicate`、`env-format`、`accounts-empty`、`account-blank` を1つずつ。場所は `projects[1].sources[0]` の形(添字は0から)。
  理由に値、URL のクエリ、ユーザー情報が入らないこと(FR-011)。足しただけの空の行は必須の項目が空の間違いになること。赤を確認する
- [X] T009 `src/config/settings.ts` の `parseSource`、`parseCredentialRule` を export する(読む処理は変えない。research R-02)。
  `src/config/settings-draft.ts` に `validateDraft(draft)` を書く(T008 を通す。FR-003、FR-005、FR-010〜FR-012、FR-023。
  読むときと同じ部品を使い、保存だけ厳しいのは `members` の `name` の重なりだけ)
- [X] T010 [P] ユニットテスト `test/unit/settings-draft.test.ts` に、変換を足す。`draftToSettings`(空の `key`、
  `service`、`startField`、`dueField` は項目ごと省く。
  `startField` と `dueField` がともに空なら取得元は URL の文字列、どちらかがあればオブジェクト。URL は書き換えない。
  中身が空の設定は `undefined`。入力の順番を保つ)と `draftFromSettings`(形の違う行は文字列の項目をそのまま、
  文字列でない項目は `JSON.stringify` して行に入れ、`loadIssues` に場所と違いの種類を入れる。URL のクエリとユーザー情報は形の違う行だけ `***`。
  配列でない設定は空の表と `shapeNotice`。上限超えは `oversize`。FR-003、FR-010、FR-025、FR-028)。赤を確認する
- [X] T011 `src/config/settings-draft.ts` に `draftToSettings` と `draftFromSettings` を書く(T010 を通す)
- [X] T012 [P] プロパティテスト `test/property/settings-draft.property.test.ts` を書く(docs/品質.md)。(1)
  保存の検査を通る設定は、読んだときにすべて使われる(行が消えない)。
  (2) 読んだときに行が消えない設定は、`members` の `name` の重なりを除いて、保存の検査を通る。
  (3) 理由の文と `saveResult` に、入力の値が入らない。(4) 下書きから設定の値への変換は、入力の順番を保つ。T011 のあとに通す
- [X] T013 [P] ユニットテスト `test/unit/settings-controller.test.ts` に、`SettingsController` の骨組みを書く。
  ports(設定の読み書き、環境変数、フォルダーと信頼、通知)を渡して、
  `ready` で `settings` を送ること、通信しないこと(MSW の `onUnhandledRequest: "error"`。research R-12)。赤を確認する
- [X] T014 `src/extension/settings-controller.ts` に、`vscode` を import しない `SettingsController`
  の骨組み(ports、`ready` と `load` の処理、
  最後に送った保存先の中身の記憶)を書く(T013 を通す。plan Summary)
- [X] T015 [P] `webview/settings.html`(CSP は課題の画面と同じ。スタイルは明るいテーマと暗いテーマの両方で読める色)と、
  `src/webview/settings-render.ts` の骨組み(3つのタブ `button[role=tab]`、`table#projects`、
  `table#credentials`、`table#members`、`div#banner`、
  上の帯 `select#target`、`button#save`、`span#dirty`)を書く。`textContent` と `value` だけで入れる(FR-015、FR-027。
  contracts/settings-ui.md)
- [X] T016 `src/webview/settings.ts`(入口。`ready` を送る、受け取った `settings` を描画する)を書く。`package.json` の `build:webview` に
  `src/webview/settings.ts` → `dist/settings.js` を足す。画面側では検査しない(research R-01、R-03)
- [X] T017 `src/extension/settings-panel.ts`(WebviewPanel を1つだけ開く、前に出す。`localResourceRoots`、CSP、送り元の確認は課題の画面と同じ関数。
  メッセージを `parseSettingsMessage` に通して `SettingsController` へ渡す)を書き、`src/extension/activate.ts` に
  コマンド `taskMultiTracker.openSettings` を登録する。`package.json` に、コマンドと `view/title` のメニューを足す
  (FR-001、FR-016。contracts/settings-ui.md の「コマンド」)

**Checkpoint**: 画面が開き、検査と変換と下書きの型がそろった。

---

## Phase 3: User Story 1 - 設定の画面で案件を足して保存する(Priority: P1)🎯 MVP

**Goal**: 空の設定から、案件を足して保存すると、ユーザーの設定に書かれ、案件の一覧に並ぶ。通信はしない。

**Independent Test**: 設定が空で画面を開き、案件を1つ足して保存し、設定に書かれたことと、案件の一覧に並ぶことを確かめる。偽の API の受信は0回。

- [X] T018 [P] [US1] ユニットテスト `test/unit/webview-settings-render.test.ts`(jsdom)に、案件の表の描画を書く。行の足す(末尾に空の行、先頭の入力欄に移る)、
  消す、上へ・下へ(先頭の上へと末尾の下へは `disabled`)、取得元の足す、GitHub Projects の URL の開始日と期限の項目名の欄、
  保存ボタンが結果を受け取るまで `disabled` になること(FR-002、FR-003、FR-006、FR-027)。赤を確認する
- [X] T019 [US1] `src/webview/settings-render.ts` と `src/webview/settings.ts` に、案件の表、編集、
  保存していない変更の印(最後に受け取った `draft` との比較。
  元に戻せば消える)、`save` と `draft` の送信、「保存しました」を書く(T018 を通す)
- [X] T020 [P] [US1] ユニットテスト `test/unit/settings-controller.test.ts` に、`save` を足す。検査を通ったとき
  `projects`、`credentials`、`members` の順に
  1つずつ書くこと、中身が空の設定は `undefined` で消すこと、選ばなかった保存先は変えないこと(SC-006)、保存後に案件の一覧を作り直す通知を出し、
  通信しないこと(FR-010、FR-017、FR-018)、`draft` をメモリに置き、`save` の成功で消すこと(research R-05)。赤を確認する
- [X] T021 [US1] `src/extension/settings-controller.ts` に `save`、`draft`、書き込みの順番、`saveResult`
  の送信を書く(T020 を通す。research R-09)。
  `src/extension/activate.ts` で、保存後に案件の一覧を作り直す(管理ツールへは取りに行かない)
- [X] T022 [P] [US1] ユニットテスト `test/unit/settings-controller.test.ts` に、閉じたあとの動きを足す。下書きが保存済みと違えば
  「保存していない設定の変更がありました」を通知し、「開き直す」で下書きを戻して開くこと。下書きが同じなら通知しないこと(FR-019)。赤を確認する
- [X] T023 [US1] `src/extension/settings-controller.ts` と `settings-panel.ts` に、パネルを閉じたあとの通知と「開き直す」を書く(T022 を通す)
- [X] T024 [US1] E2E `test/e2e/edit-settings/add-a-project-in-settings.test.ts` を書く。設定が空で画面を開き、
  案件を足して保存すると、ユーザーの設定に書かれ、
  案件の一覧に並ぶ。偽の API の受信が0回。行の消す、上下、取得元の足し、項目名。保存せず閉じると閉じたあとに知らせが出て、「開き直す」で入れた内容に戻る
  (FR-001〜FR-003、FR-006、FR-010、FR-017〜FR-019)。設定は `test/e2e/settings.json` と偽の API を使い、設定の回は別の回にする
- [X] T025 [US1] E2E `test/e2e/edit-settings/open-the-settings-screen.test.ts` を書く。「…」とコマンドパレットの2つの入口から開く。
  2回開いても1つだけで、前に出る。開いただけでは設定は変わらず、偽の API の受信が0回。キーボードだけでタブを切り替えられる
  (FR-001、FR-002、FR-016、FR-027。シナリオ `edit-settings/open-the-settings-screen`)

**Checkpoint**: US1 が単独で動く。ここで止めて確かめられる(MVP)。

---

## Phase 4: User Story 2 - 間違った設定を保存しない(Priority: P1)

**Goal**: 間違いが1つでもあれば3つとも書かず、項目の横に文字で理由が出る。入れた内容は残り、直すと保存できる。

**Independent Test**: 形の違う URL、重なる名前、重なるキーで保存し、設定が1文字も変わらず、理由が出ることを確かめる。

- [X] T026 [P] [US2] ユニットテスト `test/unit/settings-controller.test.ts` に、検査で断られたとき何も書かず `saveResult` に `issues` を返すこと、
  案件が間違いで割り当てと対応表が正しいときも3つとも書かないこと、`workspace` の保存が保存の時点でフォルダーなし・信頼なしなら断ること(FR-008、FR-011、FR-012)、
  書き込みが2つ目で失敗したとき `written` と `failed` を返し、巻き戻さず、例外の文を入れないこと(FR-022)。赤を確認する
- [X] T027 [US2] `src/extension/settings-controller.ts` に、保存の前の `validateDraft`、保存先の条件の確認、書き込みの失敗の扱いを書く(T026 を通す)
- [X] T028 [P] [US2] ユニットテスト `test/unit/webview-settings-render.test.ts` に、理由の描画を足す。項目の横の
  `span.issue`(固定の表から選ぶ文。値を入れない)、
  入力欄との `aria-describedby`、タブの名前の横の理由の数(文字で出す)、入れた内容が残ること、書けなかった設定の帯、
  `<img onerror>` を入れても要素が増えないこと(FR-011、FR-015、FR-022、FR-027)。赤を確認する
- [X] T029 [US2] `src/webview/settings-render.ts` に、理由と通知の帯の描画を書く(T028 を通す)。形の違う行を生の値のまま出し、理由を横に出す(FR-025)。
  上限を超えた設定は「画面で扱える大きさを超えています」の1行を出す(FR-028)
- [X] T030 [US2] E2E `test/e2e/edit-settings/refuse-invalid-settings.test.ts` を書く。形の違う URL、重なる名前、
  重なるキーで保存すると、設定が1文字も変わらず、
  項目の横に文字の理由が出る。入れた内容が残り、直すと保存できる。案件が間違いで、割り当てと対応表が正しいときも、3つとも書かれない
  (FR-011、FR-012、FR-022、FR-023、FR-025)

**Checkpoint**: US1 と US2 が動く。

---

## Phase 5: User Story 3 - トークンの割り当てを直し、値があるかを見る(Priority: P1)

**Goal**: 環境変数の名前ごとに「ある」「ない」だけが出る。値は画面にも、やり取りにも、どこにも出ない。

**Independent Test**: 値のある変数、ない変数、空の変数で「ある」「ない」を確かめ、値が画面にもメッセージにも出ないことを確かめる。

- [X] T031 [P] [US3] ユニットテスト `test/unit/settings-controller.test.ts` に、`presence` を足す。
  調べる名前が読み込んだ(または保存した)設定の名前と `_<キー>` 付きだけであること、
  値が空の変数は偽、200件を超えたら1つも調べず `presenceSkipped: true`、Webview から名前を受け取る種類がなく、知らないメッセージ
  (例: `AWS_SECRET_ACCESS_KEY` の問い合わせ)は何も返さず `process.env` も読まないこと。`settings` と `saveResult` の JSON に環境変数の値が含まれないこと
  (FR-013、FR-014、SC-003)。赤を確認する
- [X] T032 [US3] `src/extension/settings-controller.ts` に `presence` の計算を書く(`tokenEnvNames` と
  `hasValue` を使う。T031 を通す。research R-08)
- [X] T033 [P] [US3] ユニットテスト `test/unit/webview-settings-render.test.ts` に、割り当ての表を足す。「ある」「ない」の欄は文字だけで入力欄にしないこと、
  `presence` にない名前は「保存すると分かります」、行の下に `_<キー>` 付きの名前、値を入れる欄がないこと、環境変数の名前の入力は `type=text` と
  `autocomplete=off`、`presenceSkipped` の1行(FR-004、FR-013、FR-014、research R-10)。赤を確認する
- [X] T034 [US3] `src/webview/settings-render.ts` に、割り当ての表の描画を書く(`tokenEnvNames` を共有。T033 を通す)
- [X] T035 [US3] E2E `test/e2e/edit-settings/assign-a-token-in-settings.test.ts` を書く。値のある変数は「ある」、
  ない変数と空の変数は「ない」。編集中の名前は
  「保存すると分かります」。値を入れる欄がない。環境変数の値が画面の文字にもメッセージにも出ない(FR-004、FR-013、FR-014)

**Checkpoint**: US1〜US3(P1)がそろった。

---

## Phase 6: User Story 4 - 設定をこのフォルダーに保存する(Priority: P2)

**Goal**: 信頼したフォルダーで「このフォルダー」に保存でき、ユーザーの設定は変わらない。選べない条件を守る。

**Independent Test**: 信頼したフォルダー、信頼していないフォルダー、フォルダーなしの3つで、保存先の選べる範囲と書かれる場所を確かめる。

- [X] T036 [P] [US4] ユニットテスト `test/unit/settings-controller.test.ts` に、保存先を足す。
  開くときの保存先の初期値(フォルダーの設定に案件があれば `workspace`、なければ `global`)、
  `no-folder` と `untrusted` で `workspace` を選べないこと、信頼していないときはフォルダーの設定を読まないこと、`load` で読み直すこと、
  `other`(もう一方の保存先に案件、対応表、割り当てがあるか)、新しい送り先の確認の記録を作らず更新しないこと(FR-007〜FR-009、FR-024、FR-026)。赤を確認する
- [X] T037 [US4] `src/extension/settings-controller.ts` と `settings-panel.ts` に、
  保存先ごとの読み書きを書く(`inspect()` の `globalValue` と `workspaceValue`、
  `update` の `Global` と `Workspace`。T036 を通す。research R-09、R-11)
- [X] T038 [P] [US4] ユニットテスト `test/unit/webview-settings-render.test.ts` に、保存先の選択を足す。選べない保存先は
  `disabled` で理由は `#target-note`、
  `p#other-note` の1行(案件と対応表は使われない、割り当ては足し合わせる。FR-026)、変更があるときの保存先の切り替えは確認の帯を出し、
  「捨てる」で `load`(FR-009、research R-11)。赤を確認する
- [X] T039 [US4] `src/webview/settings-render.ts` と `settings.ts` に、保存先の選択、`#other-note`、切り替えの確認の帯を書く(T038 を通す)
- [X] T040 [US4] E2E `test/e2e/edit-settings/save-settings-to-the-folder.test.ts` を書く。
  信頼したフォルダーで「このフォルダー」に保存すると、フォルダーの設定に書かれ、
  ユーザーの設定は変わらない。フォルダーなし、信頼していないフォルダーでは選べない。信頼していないフォルダーの設定は読まれない。
  保存したあとの最初の更新で新しい送り先の確認が出る(`refresh-project-tasks/confirm-a-new-token-destination`)
  (FR-007、FR-008、FR-024。シナリオ `edit-settings/save-settings-to-the-folder`)
- [X] T041 [US4] E2E `test/e2e/edit-settings/switch-the-save-target.test.ts` を書く。保存先を切り替えると、その保存先の中身になり、
  もう一方は変わらない。変更があれば捨ててよいかを聞く。「このフォルダー」のとき、ユーザーの設定との関係が1行出る
  (FR-009、FR-026。シナリオ `edit-settings/switch-the-save-target`)

**Checkpoint**: US4 が動く。

---

## Phase 7: User Story 5 - 担当者の対応表を直す(Priority: P2)

**Goal**: 対応表を1行に1人で直して保存できる。対応表だけが空なら、その保存先から設定が消える。

**Independent Test**: 対応表に1人を足して保存し、設定に書かれたことを確かめる。名前が空、表記が0の行は断られる。

- [X] T042 [P] [US5] ユニットテスト `test/unit/webview-settings-render.test.ts` に、対応表の描画を足す(名前、表記をいくつでも、消す。FR-005、FR-027)。
  `test/unit/settings-controller.test.ts` に、対応表だけが空のとき `members` を `undefined` で消し、ほかの2つは書くことを足す。赤を確認する
- [X] T043 [US5] `src/webview/settings-render.ts` に対応表の表を書き、`SettingsController` の `members` の書き込みを確かめる(T042 を通す)。
- [X] T044 [US5] E2E `test/e2e/edit-settings/edit-members-in-settings.test.ts` を書く。対応表に1人足して保存すると、選んだ保存先に書かれる。
  名前が重なると、何も書かれず、その名前の横に理由が出る(FR-005、FR-023。シナリオ `edit-settings/edit-members-in-settings`)

**Checkpoint**: US5 が動く。

---

## Phase 8: User Story 6 - 外で設定が変わったときと、閉じるとき(Priority: P3)

**Goal**: 外での変更は、変更がなければ自動で読み直し、あれば選ばせる。自分の保存では出ない。初めての保存の知らせは1回だけ。

**Independent Test**: 画面を開いたまま設定を外から変え、変更のあるなしの2通りで確かめる。

- [X] T045 [P] [US6] ユニットテスト `test/unit/settings-controller.test.ts` に、外での変更を足す。最後に送った中身と違うときだけ `settings` を送ること、
  自分の保存(`saving` の間と、書き終えたあとの比べ)では送らないこと、初めての保存の通知が保存先ごとに1回で、パネルを閉じると忘れること
  (FR-020、FR-021、research R-04、R-09)。赤を確認する
- [X] T046 [US6] `src/extension/settings-controller.ts` に、設定の変更の通知の処理と、初めての保存の通知を書く(T045 を通す)
- [X] T047 [P] [US6] ユニットテスト `test/unit/webview-settings-render.test.ts` に、問い合わせの答えでない `settings` を受け取ったとき、変更がなければ反映し、
  あれば「設定が外で変わりました」と「読み直す」を出し、選ぶまで入れた内容を残すことを足す(FR-020)。赤を確認する
- [X] T048 [US6] `src/webview/settings.ts` に、外での変更の扱いを書く(T047 を通す)。
- [X] T049 [US6] E2E `test/e2e/edit-settings/reload-settings-changed-outside.test.ts` を書く。画面を開いたまま設定を外から変える。
  変更がなければ読み直す。あれば「設定が外で変わりました」が出て、選ぶまで入れた内容が消えない。この画面からの保存では出ない
  (FR-020。シナリオ `edit-settings/reload-settings-changed-outside`)

**Checkpoint**: すべてのストーリーがそろった。

---

## Phase 9: Polish & Cross-Cutting Concerns

- [X] T050 [P] カバレッジの対象(`src/config/`、`src/core/`)の閾値を満たすことを `pnpm run test:coverage` で確かめる。
  `stryker.config.json` の範囲は変えない(plan Technical Context)
- [X] T051 [P] `pnpm run check:read-only` が、新しい呼び出しを止めないことと、書き込み系の呼び出しがないことを確かめる(constitution II)。
  トークンの値が、ログ、エラー文、メッセージに入らないことを、ユニットで確かめた箇所を見直す(constitution I)
- [X] T052 docs/品質.md の品質ゲートを順に動かす
  (`pnpm run format:check && pnpm run lint && pnpm run check:read-only && pnpm run typecheck`、`pnpm
  run test:coverage`、
  `pnpm run test:mutation --incremental`、`pnpm run package`、`pnpm run test:e2e`)。合否は終了コードで決める。
  [quickstart.md](quickstart.md) の対応表の8つのシナリオがすべて通ることを確かめる
  (E2E の実行は CI のみ。手元では `tsc -p test/e2e/tsconfig.json --noEmit` の型検査まで)
- [X] T053 `markdownlint-cli2` を `specs/008-settings-screen/` に通す(`product-model/` を変えていないので `pdd-kit lint` は不要)
- [ ] T054 手動の確認([quickstart.md](quickstart.md) の2項目)。明るいテーマと暗いテーマで理由と印が読めること。本物の VS Code で設定のファイルを直接編集して保存すると画面が
  読み直されること。確かめられないときは、未確認と報告する
- [X] T055 機能の PR を出す前に、plan.md の Design Feedback の全行(#49、#51、#54)に設計 PR があり、
  main にマージされているか `gh pr view` で確かめる。
  main が進んでいれば取り込む。マージされていなければ、機能の PR はマージせず、人に知らせる
- [X] T056 PR を出す前に `pdd-verify` で製品モデルと実装を突き合わせる(AGENTS.md)。食い違いは止めて人に聞く

---

## Dependencies & Execution Order

- Setup(T001)→ Foundational(T002〜T017)→ ストーリー。
- Foundational の中: T003 は T002 のあと、T005 は T004 のあと、T007 は T006 のあと、T009 は T008 のあと、T011 は T010 と T009 のあと、
  T012 は T011 のあと、T014 は T013 と T003 のあと、T016 は T015 と T003 のあと、T017 は T014 と T016 のあと。
  T002、T004、T006、T008、T010、T013、T015 は別のファイルなので並行できる(`settings-draft.test.ts` を共有する T008 と T010 は同時に編集しない)。
- US1(T018〜T025)は Foundational のあと。US2(T026〜T030)は US1 の T021 に依存する。US3(T031〜T035)は T005、T007、T021 に依存する。
  US4(T036〜T041)は T021 に依存する。US5(T042〜T044)は T021 に依存する。US6(T045〜T049)は T021 と T037 に依存する。
- 同じファイルを触るもの(`src/extension/settings-controller.ts`: T014、T021、T023、T027、T032、T037、T046。
  `src/webview/settings-render.ts`: T015、T019、T029、T034、T039、T043)は、順番に行う。
  `test/unit/settings-controller.test.ts` と `test/unit/webview-settings-render.test.ts` も、同時に編集しない。
- Polish は、すべてのストーリーのあと。T055 は PR を出す前。
- 各ストーリーは、テストを書いて赤を確認してから実装する。

### Parallel Opportunities

- Foundational: T002、T004、T006、T008、T013、T015(別のテストとファイル)。
- ストーリーの中のテスト(T018 と T020、T026 と T028、T031 と T033)は、別のファイルなので並行できる。

## Implementation Strategy

1. MVP: Setup、Foundational、US1 まで。空の設定から案件を足して保存でき、案件の一覧に並ぶ状態で止めて確かめる。
2. US2、US3(どちらも P1)を足す。間違いを断り、「ある」「ない」を出す。
3. US4、US5(P2)、US6(P3)を足す。
4. Polish で、品質ゲートと `pdd-verify` を通す。
