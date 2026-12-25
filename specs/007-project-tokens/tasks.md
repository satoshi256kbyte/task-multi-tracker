# Tasks: 案件ごとのトークンと、.vscode の設定(project-tokens)

**Input**: [plan.md](plan.md)、[spec.md](spec.md)、[data-model.md](data-model.md)、[research.md](research.md)、
[contracts/settings-and-confirm.md](contracts/settings-and-confirm.md)、[quickstart.md](quickstart.md)

**Tests**: テストを作る。constitution の原則 IV と [docs/品質.md](../../docs/品質.md) が求める。ビジネスロジックはユニットとプロパティ、
製品モデルのシナリオ4つは E2E を1つずつ。スクリプトや文書の中身を読むテストは作らない。

**Organization**: ユーザーストーリーごとに分ける。型と決まりの正本は [docs/](../../docs/README.md)。ここでは繰り返さない。

**Gate**: 設計 PR #49 と #51 はマージ済み(spec.md と plan.md の Design Feedback の全行に設計 PR がある)。
実装中に `product-model/`、`docs/`、constitution は書き換えない。食い違いを見つけたら止めて人に聞く。
製品のコードに、テストのための分岐は入れない。006(上限の扱い)の内容は変えない。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別のファイルで、未完了のタスクに依存しないので並行できる
- **[Story]**: US1〜US4(spec.md のユーザーストーリー)

## Phase 1: Setup

- [X] T001 `pnpm install --frozen-lockfile` が終了コード0で通ることを確かめる。実行時の依存は足さない(plan Technical Context)

---

## Phase 2: Foundational(すべてのストーリーの前提)

**⚠ CRITICAL**: このフェーズが終わるまで、ストーリーの作業を始めない。

- [X] T002 [P] ユニットテスト `test/unit/config.test.ts` に、`Project.key` の検査を足す。`^[A-Z0-9_]{1,32}$` に合わない `key`(小文字、33文字、空、
  `-` を含む)は、その案件を外し、案件名と `projects[1].key` の形の場所だけで通知する(`key` の値、設定の値を通知に入れない)。
  `key` が案件どうしで重なるときも同じ(FR-015、FR-017)。赤を確認する
- [X] T003 `src/config/settings.ts` に `Project.key?` と `key` の検査を書く。`ResolvedSource` に `sourceId`(今の
  `<サービス>:<ホスト>/<パス>`)を足し、
  `key` を控えの項目のキー(`key` のある案件は `<案件のキー>@<sourceId>`、ない案件は `sourceId`)にする。案件の中の重なりの除去と
  `credentials` の合致は `sourceId` と `url` で行う(T002 を通す。FR-005、FR-017。data-model.md、research R-04)
- [X] T004 [P] ユニットテスト `test/unit/cache.test.ts` に、`PROJECTS_KEY` が `<KEY>@github:...` の形を許し、先頭が `github:` の今の形も読めること、
  控えの版が 4 のままであること、どの案件も使っていない項目は次の保存で消えることを足す。赤を確認する
- [X] T005 `src/storage/cache.ts` の `PROJECTS_KEY` の正規表現が `<KEY>@` の接頭辞を許すようにする(T004 を通す。版は上げない。FR-005。research R-04)

**Checkpoint**: `key` の型と、控えのキーがそろった。

---

## Phase 3: User Story 1 - 案件ごとのトークンで更新する (Priority: P1) 🎯 MVP

**Goal**: `key` のある案件は `_<キー>` 付きの環境変数を先に探し、控えを案件ごとに分ける。

**Independent Test**: 同じリポジトリをキーなしの案件と `ACME` の案件に入れ、偽の API が受けたトークンと、画面の課題を案件ごとに確かめる。

### Tests for User Story 1

- [X] T006 [P] [US1] ユニットテスト `test/unit/env.test.ts` に、`lookupToken(source, rules, projectKey, env)` を足す。
  FR-001 の表(`key` あり: `[GITHUB_TOKEN_ACME, GITHUB_TOKEN]`、なし: `[GITHUB_TOKEN]`)、`_ACME` 付きが空の文字列なら元の名前を使うこと、
  両方ないと `missing` が探した名前の並びだけを持つこと(値を持たない)、`credentials` の `tokenEnv`(`BACKLOG_API_KEY_OTHER` →
  `BACKLOG_API_KEY_OTHER_ACME`)、
  戻りの `baseEnvName`。赤を確認する
- [X] T007 [P] [US1] プロパティテスト `test/property/token-lookup.property.test.ts` を書く。探す名前は常に高々2つで、`_<キー>` 付きと元の名前だけ、
  `key` なしでは `_` 付きを探さない、空の文字列の名前は選ばれない、どの入力でも戻りにトークンの値が名前の並びに入らないこと
  (FR-001、FR-002、FR-004。docs/品質.md の追加3項目の(1))
- [X] T008 [P] [US1] ユニットテスト `test/unit/errors.test.ts` に、`SourceError.envNames`(配列)の文「A と B」の形、値が入らないことを足す。赤を確認する
- [X] T009 [P] [US1] ユニットテスト `test/unit/refresh.test.ts` に、同じ取得元をキーなしの案件と `ACME` の案件に入れたとき、控えが
  `<ACME>@...` と `...` に分かれ、それぞれの取得で選んだトークンが案件のキーによること、全部取り直しが同じ単位で動くことを足す。赤を確認する

### Implementation for User Story 1

- [X] T010 [US1] `src/config/env.ts` に、探す名前の並びを作る `lookupToken`(`TokenLookup` の型)を書く。空の文字列はないものとして飛ばす
  (T006、T007 を通す。FR-001〜FR-004。data-model.md、research R-05)
- [X] T011 [US1] `src/core/errors.ts` の `SourceError.envName` を `envNames: string[]` にし、文を直す。
  `src/extension/commands.ts`、
  `src/core/view-state.ts`、`src/core/messages.ts`、`src/webview/render.ts` の使う側を直す(T008 を通す。画面の文字は `textContent`。
  FR-004、FR-015。research R-05 の影響)
- [X] T012 [US1] `src/extension/refresh.ts` と `src/extension/refetch.ts` で、案件の `key` を `lookupToken` に渡し、控えのキーに案件の
  `key` を含む
  `source.key` を使う。どの取得元も、その案件のキーで探す(T009 を通す。FR-001、FR-002、FR-005。006 の `RateLimitGate`、`CallMeter`、
  `fetchComments` の流れは変えない)
- [X] T013 [P] [US1] E2E `test/e2e/refresh-project-tasks/refresh-with-a-project-token.test.ts` を書く。偽の API が受けたトークンが、
  キーなしの案件は共通、
  `ACME` の案件は `_ACME`。`_ACME` がなければ共通。`BACKLOG_API_KEY_OTHER_ACME` の例。両方なければ探した2つの名前だけを通知し通信0回。
  同じ取得元を2つの案件に入れても課題が混ざらない(`refresh-with-a-project-token`。SC-001、SC-002)。
  `test/e2e/support/env.ts` に環境変数を足す必要があればここで足す

**Checkpoint**: 案件ごとのトークンで更新でき、US1 は単独で確かめられる。

---

## Phase 4: User Story 2 - 案件の設定を .vscode にも書く (Priority: P1)

**Goal**: `projects`、`credentials`、`members` をワークスペースの設定にも書け、読み分けと足し合わせが決まりどおりに動く。

**Independent Test**: ユーザーの設定とワークスペースの設定の両方に書き、案件の一覧、対応表、送るトークンを確かめる。

### Tests for User Story 2

- [X] T014 [P] [US2] ユニットテスト `test/unit/config.test.ts` と `test/unit/settings-members.test.ts` に、
  `readSettings(config, trusted)` と
  `readMembers(config, trusted)` を足す。`workspaceValue` があればそれだけ(空の配列も「ある」)、なければ `globalValue`、`members` が配列でなければ空の対応表と
  場所だけの通知、`mergeCredentials` で同じ `urlPrefix` はワークスペースの行が勝つこと、同じ場所の中で同じ `urlPrefix` が2つなら形の違いとして通知すること、
  `userCredentials` と `userHosts` が別に残ること(FR-007、FR-008、FR-015)。赤を確認する
- [X] T015 [P] [US2] プロパティテスト `test/property/credentials-merge.property.test.ts` を書く。同じ `urlPrefix` ならワークスペースの行が勝ち、
  それ以外は一番長い `urlPrefix` が勝つこと。ユーザーだけ、ワークスペースだけ、両方の足し合わせが、順序によらず同じ結果になること
  (FR-008。docs/品質.md の追加3項目の(2))

### Implementation for User Story 2

- [X] T016 [US2] `src/config/settings.ts` に `readSettings`、`readMembers`、`mergeCredentials` を書く。`LoadedSettings` に
  `userCredentials` と `userHosts` を足す。
  VS Code に依存させず、信頼の有無は呼び出し側が渡す(T014、T015 を通す。FR-006〜FR-009。data-model.md、research R-01)
- [X] T017 [US2] `package.json` の3つの設定の `scope` を `window` にし、`projects` の項目に `key`(`^[A-Z0-9_]{1,32}$`)を足す。
  `src/extension/activate.ts` で、`inspect()` の戻りを `readSettings` に渡して読み直す。マルチルートでは `.code-workspace` の値だけを使い、
  各フォルダーの `.vscode/settings.json` の3つは使わない(FR-006、FR-009。contracts/settings-and-confirm.md)
- [X] T018 [US2] `src/extension/activate.ts` で、`onDidChangeConfiguration`(この3つ)で案件の一覧を作り直す。通信しない(FR-011。
  constitution III。research R-03)
- [X] T019 [P] [US2] E2E `test/e2e/view-project-tasks/view-projects-of-a-folder.test.ts` を書く。
  ワークスペースの案件だけが並ぶ(ユーザーの案件は出ない)、
  なければユーザーの案件、`members` の読み分け、`credentials` の足し合わせと優先順位、マルチルートでは `.code-workspace` だけ、設定の変更で一覧が変わること
  (`view-projects-of-a-folder`。FR-006〜FR-009、FR-011)

**Checkpoint**: ワークスペースの設定が読まれる(信頼の扱いは US3)。

---

## Phase 5: User Story 3 - 信頼していないフォルダーの設定を使わない (Priority: P1)

**Goal**: 制限モードでワークスペースの3つの設定を使わず、通信もしない。信頼したら切り替わる。

**Independent Test**: 制限モードでワークスペースに案件を書き、ユーザーの案件だけが並び通信0回であること。信頼後にワークスペースの案件に切り替わること。

### Tests for User Story 3

- [X] T020 [P] [US3] ユニットテスト `test/unit/config.test.ts` と `test/unit/settings-members.test.ts` に、`trusted = false`
  のとき `projects`、`credentials`、`members` が
  `globalValue` だけになり、ワークスペースの値は一切使われないことを足す(FR-010)。赤を確認する
- [X] T021 [P] [US3] プロパティテスト `test/property/credentials-merge.property.test.ts` に、`trusted = false`
  ならワークスペースの値の内容によらず結果が
  ユーザーの設定だけから決まる性質を足す(SC-003)

### Implementation for User Story 3

- [X] T022 [US3] `package.json` に `capabilities.untrustedWorkspaces`(`supported: "limited"`、`description`、
  `restrictedConfigurations` に3つの設定)を足す。
  `src/extension/activate.ts` が `vscode.workspace.isTrusted` を `readSettings` に渡し、`onDidGrantWorkspaceTrust`
  で読み直して案件の一覧を作り直す
  (T020、T021 を通す。FR-010、FR-011。contracts/settings-and-confirm.md、research R-02、R-03)
- [X] T023 [US3] ExTester で「このフォルダーを信頼する」を操作できるかを確かめる(research R-06 の最初の確認)。`test/e2e/run.mjs` が、
  信頼を有効にした別の起動設定と、案件を書いた `.vscode/settings.json` を持つ小さなフォルダーを組む。`test/e2e/settings.json` の
  `security.workspace.trust.enabled: false` は変えず、既存の E2E を守る。操作できなければ、制限モードを確かめるところまでにして、
  信頼後の切り替えは quickstart の手動の確認に回す(research R-06 の Fallback)
- [X] T024 [P] [US3] E2E `test/e2e/view-project-tasks/ignore-projects-of-an-untrusted-folder.test.ts` を書く。
  制限モードでユーザーの案件だけが並び、
  更新を押してもワークスペースの案件で通信しない(通信0回)。信頼すると切り替わる(T023 で操作できるとき)
  (`ignore-projects-of-an-untrusted-folder`、`view-projects-of-a-folder`。FR-010、FR-011、SC-003)

**Checkpoint**: 信頼の扱いが決まりどおりに動く。

---

## Phase 6: User Story 4 - 新しい送り先へ送る前に確かめる (Priority: P1)

**Goal**: ワークスペースの設定だけが理由で決まった新しい「ホストと環境変数の組」へ、確かめの前にトークンを送らない。

**Independent Test**: ワークスペースの `credentials` と `projects` に新しい組を書き、ダイアログの文、「送る」「送らない」「閉じる」、次の更新を確かめる。

**依存**: US1(実際の環境変数の名前)と US2(ワークスペースの `credentials` と `userCredentials`)。

### Tests for User Story 4

- [X] T025 [P] [US4] ユニットテスト `test/unit/destinations.test.ts` を書く。`destinationOf`(`host` は `new URL(url).host`、
  ポート付き、punycode のまま)、
  `destinationKey`(`<host>|<envName>`)、`needsConfirmation` の規則(research R-07:
  (1) ユーザーの `credentials` の行に合い元の名前が同じなら不要、(2) 固定ホストのデフォルト `github.com`、`gitlab.com` は不要、
  (3) ワイルドカードのデフォルト `*.backlog.com`、`*.backlog.jp` は、そのホストがユーザーの `projects` の取得元にあるときだけ不要、
  (4) ワークスペースの `projects` だけが決めたホストは要る、(5) `_<キー>` 付きは、元の名前の組が選んだ送り先なら不要、(6) トークンがなければ要らない)、
  `isDisplayable`(253文字)、`confirmText` の文と値が入らないこと、`declinedNote` が取得元の名前を並べ値を含まないこと(FR-012〜FR-014。赤を確認する)
- [X] T026 [P] [US4] プロパティテスト `test/property/destinations.property.test.ts` を書く。ユーザーの設定とデフォルトで出る組は常に確かめ不要、
  `key` が違えば別の組、`destinationKey` の文字列に URL のパスとクエリが入らないこと(FR-012、FR-013。docs/品質.md の追加3項目の(3))
- [X] T027 [P] [US4] ユニットテスト `test/unit/refresh.test.ts` と `test/unit/refetch.test.ts` に、(1) 確かめが要る組は
  `confirmDestination` の答えが出るまで
  通信しない、(2) 同じ組を使う3つの取得元で聞くのは1回で、答えは更新の間ずっと3つに使う、「送らない」も聞き直さない、(3) 「送らない」と閉じるは取得元の
  `declined` で、通信なし、通知は組ごとに1回で取得元の名前をまとめる、(4) 「送る」の組は覚え、次の更新では聞かない、(5) 返事を待つ間に設定が変わっても
  その更新は始めた時点の設定で行う、(6) 253文字を超えるホストは聞かずに「送らない」と同じ、を足す。赤を確認する

### Implementation for User Story 4

- [X] T028 [US4] `src/core/destinations.ts` を新しく書く(`Destination`、`destinationOf`、`destinationKey`、
  `needsConfirmation`、`isDisplayable`、
  `confirmText`、`declinedNote`)。VS Code に依存させない(T025、T026 を通す。FR-012〜FR-014。data-model.md、research R-07)
- [X] T029 [US4] `src/core/errors.ts` に `SourceErrorKind` の `declined` を足し、文を書く。`SourceOutcome` に `declined?:
  Destination` を足し、
  `notificationsFor` と `notificationsForRefetch` が同じ組の結果を1つにまとめて1回だけ通知する(FR-014。data-model.md、research R-08)
- [X] T030 [US4] `src/extension/confirm.ts` を新しく書く。`vscode.window.showWarningMessage(文, { modal: true }, "送る",
  "送らない")` で確かめ、
  「送る」のときだけ `workspaceState` の `taskMultiTracker.confirmedDestinations` に `<host>|<envName>` を足す。閉じたら「送らない」と同じ。
  トークン、URL、パスは持たない(FR-013、FR-014。research R-09)
- [X] T031 [US4] `src/extension/refresh.ts`、`src/extension/refetch.ts`、`src/extension/commands.ts` で、トークンを選んだあと送る前に、
  更新(全部取り直し)ごとの「組から答えへの写し」を作って `confirmDestination(d, labels)` を呼ぶ。「送らない」と閉じると、その取得元を取りに行かない。
  返事を待つ間の設定の変更は、始めた時点の設定を使い続ける(T027 を通す。FR-012〜FR-014。006 の流れは変えない。research R-08)
- [X] T032 [P] [US4] E2E `test/e2e/refresh-project-tasks/confirm-a-new-token-destination.test.ts` を書く。
  ワークスペースの新しい組でダイアログの文が
  「このフォルダーの設定は、環境変数 {名前} のトークンを {ホスト} に送ります。送りますか」でトークンの値が出ない。「送る」で取り、次の更新では聞かない。
  「送らない」と閉じるで通信0回、通知は組ごとに1回。同じ組を使う3つの取得元で聞くのは1回。ワークスペースの `projects` の新しいホストでも聞く。
  `key` を変えると新しい組として聞く。ユーザーの設定やデフォルトの組は聞かない(`confirm-a-new-token-destination`。FR-012〜FR-014。SC-004、SC-006)

**Checkpoint**: 4つのストーリーがそろった。

---

## Phase 7: Polish & Cross-Cutting

- [X] T033 [P] `README.md` の「案件の設定」を直す。書ける場所(ユーザーの設定、`.vscode/settings.json`、`.code-workspace`)、`projects` と `members` は
  ワークスペースにあればそれだけを使うこと、`credentials` は足し合わせること、制限モードではワークスペースの設定を使わないこと、
  新しい送り先は送る前に確かめること、`_<キー>` の環境変数の名前を、利用者の言葉で書く。「ワークスペースに書いても使われません」を直す(FR-016)。
  ビルド手順は書かない。markdownlint-cli2 を通す
- [X] T034 [P] 通知とダイアログに値が入らないことを確かめるユニットテストが T002、T008、T025 にそろっていることを見る。足りなければ足す
  (FR-004、FR-015、SC-004。スクリプトや文書を読むテストは作らない)
- [X] T035 品質ゲート([docs/品質.md](../../docs/品質.md#品質ゲート))の13の検査と `pnpm run test:coverage`、`pnpm run package`、`pnpm run
  test:e2e` を通す。
  合否は終了コードで決める(`if 検査 >log 2>&1; then ...; else ログを表示; fi`)。変異テスト(StrykerJS、`src/core/**`、`src/adapters/**`)の
  生き残りを確かめる
- [ ] T036 `quickstart.md` の手動の確認(1: 実際の VS Code で制限モードと信頼の切り替え。T023 で操作できなかったときだけ。2: 本物のサービスには送らない)を行い、
  SC-005(受け入れシナリオ23件に自動の確認が1つ以上)を表で突き合わせる
- [X] T037 `pdd-verify` で製品モデルと実装を突き合わせる(PR を出す前。AGENTS.md)。`product-model/` を変えたものはないので `pdd-kit lint` は不要。
  食い違いは止めて人に聞く。一時ファイル、`node_modules` 以外の生成物(`.local/`、`__pycache__/`、テストの出力)が `git status --short` に残っていないことを確かめる

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 → US1、US2 → US3 → US4 → Polish。
- US1 と US2 は、別のファイルが中心なので並行できる(US1: `env.ts`、`errors.ts`、`refresh.ts`。US2: `settings.ts`、`package.json`、`activate.ts`)。
  ただし T012 と T017 はどちらも `refresh.ts` と `activate.ts` に近いので、片方が終わってから進める。
- US3 は US2 の `readSettings` に `trusted` を渡す形に依存する(T016 の後)。
- US4 は US1(`lookupToken` の `envName`)と US2(`userCredentials`、`userHosts`)の後。
- 各ストーリーの中は、テストを書いて赤を確認 → 実装 → 緑。

## Parallel Examples

- Phase 2: T002 と T004(別のテストファイル)
- US1: T006、T007、T008、T009(別のテストファイル)
- US2: T014 と T015、US3: T020 と T021
- US4: T025、T026、T027(別のテストファイル)

## Implementation Strategy

- **MVP**: US1(案件ごとのトークン)。ただし FR-003 の安全は US4 の確かめと組になるので、リリースは US1〜US4 をそろえる。
- US1 → US2 → US3 → US4 の順に、各ストーリーの終わりで品質ゲートの該当検査とユニット・プロパティを通す。
- E2E は、ストーリーごとに1シナリオ1ファイル。
- 全タスクの終わりに T035 の品質ゲートと T037 の `pdd-verify`。コミットは、利用者の指示があるときだけ。
