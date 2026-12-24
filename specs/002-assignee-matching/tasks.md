# Tasks: 担当者の名寄せ(assignee-matching)

**Input**: [plan.md](plan.md)、[spec.md](spec.md)、[data-model.md](data-model.md)、[research.md](research.md)、
[contracts/](contracts/)、[quickstart.md](quickstart.md)

**Tests**: テストを作る。constitution の原則 IV と [docs/品質.md](../../docs/品質.md) が求める。E2E の名前は
シナリオの id にそろえる。純粋関数 `assignee.ts` はユニットとプロパティ。スクリプトや文書の中身を読むテストは作らない。
赤(失敗)を確かめてから実装する。

**Organization**: ユーザーストーリーごとに分ける。型と決まりの正本は [docs/](../../docs/README.md)。ここでは繰り返さない。
001 の構成(`src/core`、`src/config`、`src/extension`、`src/webview`)に足す。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別のファイルで、未完了のタスクに依存しないので並行できる
- **[Story]**: US1〜US3(spec.md のユーザーストーリー)

## Phase 1: Setup

- [x] T001 設計の PR #16(merged)の状態と、plan.md の Design Feedback 8行目(関数の形)も #16 が持つことを確かめる。
  #16 は merged なので、PR 本文の `Depends on #16` で足りる
  (`specs/002-assignee-matching/plan.md`)
- [ ] T002 [P] `package.json` に `taskMultiTracker.members`(`"scope": "application"`、配列、
  [docs/データ構造.md](../../docs/データ構造.md#taskmultitrackermembers) の形)と、コマンド
  `taskMultiTracker.showAssignees`(タイトル「担当者の名寄せを見る」)を足す。実行時の依存は足さない

---

## Phase 2: Foundational(すべてのストーリーの前提)

**⚠ CRITICAL**: このフェーズが終わるまで、ストーリーの作業を始めない。

- [ ] T003 [P] `src/core/assignee.ts` に型 `Member { name: string; accounts: string[] }`、`AssigneeIndex`、
  `Person { kind: "member" | "auto" | "unmatched"; displayName; spellings; auto }` を
  [data-model.md](data-model.md) のとおり書く。VS Code に依存しない
- [ ] T004 [P] `src/core/messages.ts` の `TaskView` に `assigneeName: string | null` と `assigneeTip: string | null`
  を足す。Webview から拡張機能へのメッセージは増やさない([contracts/assignee-matching.md](contracts/assignee-matching.md))
- [ ] T005 [P] `src/config/settings.ts` に `readMembers` を足す。`inspect("members").globalValue` だけを読む
  (FR-002、research R-07)。戻り値は検査済みの `Member[]` と `issues`(場所の文字列の配列)

**Checkpoint**: 型と読み取り口がそろった。ストーリーを始められる。

---

## Phase 3: User Story 1 - 対応表で同じ人をまとめる (Priority: P1) 🎯 MVP

**Goal**: 対応表に書いた表記が、全案件で、メンバーの `name` で課題の一覧の「担当」に出る。

**Independent Test**: 3サービスの課題に同じ人の違う表記を入れ、対応表を書いて一覧を開くと、担当がすべて
「山田 太郎」になる。

### Tests for User Story 1(赤を確かめてから実装する)

- [ ] T006 [P] [US1] `test/unit/assignee.test.ts` に `normalizeKey`(空白[半角、全角]、ASCII の記号
  `!`〜`/` `:`〜`@` `[`〜`` ` `` `{`〜`~`、大文字小文字。全角の記号は残る)と、`buildAssigneeIndex` の対応表の
  照合(そろえた文字列で比べる、複数メンバーに当てはまるときは上が勝つ、`name` だけでは照合しない)を書く
  (FR-001、FR-003、FR-004、Clarifications)
- [ ] T007 [P] [US1] `test/unit/settings-members.test.ts` に `readMembers` の検査を書く。`name` が空、100文字超、
  `name` の重なり(上を残す)、`accounts` が空、要素が文字列でない、そろえた文字列が空、`members` が配列でない。
  `issues` に `members[2].name`、`members[0].accounts[1]` の形の場所だけが入り、設定の値が入らない
  (FR-010、SC-005)
- [ ] T008 [P] [US1] `test/property/assignee.property.test.ts` に、課題の順番を入れ替えても `resolve` の結果が
  変わらない性質を書く(fast-check。FR-011)
- [ ] T009 [P] [US1] `test/e2e/match-assignees/match-by-member-table.test.ts` を書く。3サービスの課題の担当が
  メンバーの名前で出る、2案件で同じ名前、1つの表記が2人に当てはまるときは上のメンバー、偽の API への通信が0回、
  保存した控えの担当が元の表記のまま(FR-001〜FR-003、FR-008、SC-001、SC-004)。
  対応表は設定のユーザーの値に書き、[quickstart.md](quickstart.md) の対応に合わせる

### Implementation for User Story 1

- [ ] T010 [US1] `src/core/assignee.ts` に `normalizeKey(text)` を書く。①空白(`\s` と U+3000)と ASCII の記号を
  取り除く ②`toLowerCase()`。NFKC は使わない(research R-02。FR-004)
- [ ] T011 [US1] `src/core/assignee.ts` に `buildAssigneeIndex(tasks, members)` の対応表の部分(`byAccount`:
  そろえた文字列 → メンバーの番号。上のメンバーが先)と、`resolve(index, assignee)` を書く。担当 `null` のときだけ
  `null`(担当なし)を返し、決まらない担当者は元の表記を返す(contracts)。表示名は100文字を超える分を切って `…` を付ける(比べるのは切る前。FR-006、FR-009、research R-05)
- [ ] T012 [US1] `src/config/settings.ts` の `readMembers` を、T007 を通るように実装する。通知は場所だけ(FR-010)
- [ ] T013 [US1] `src/core/view-state.ts` の `buildState` に、全案件の控えから索引を作る処理を足す。同じ取得元を共有する
  案件は課題の `id` で1件にして数える。課題ごとに `assigneeName` を決める(`assignee` は Webview へ渡さない。
  research R-05、R-06)
- [ ] T014 [US1] `src/webview/render.ts` の「担当」の列を `assigneeName` の `textContent` にする。`innerHTML` を
  使わない(FR-009)
- [ ] T015 [US1] `src/extension/activate.ts` で `readMembers` を読み、`issues` があれば場所だけを通知する。
  `onDidChangeConfiguration` で `members` も読み直し、`panels.refreshAll()` で描き直す。外部へ取りに行かない
  (FR-008、FR-010、research R-07)

**Checkpoint**: 対応表だけで名寄せが動く。T006〜T009 が通る。

---

## Phase 4: User Story 2 - 表記の近い担当者を自動でまとめ、確かめる (Priority: P2)

**Goal**: 対応表にない担当者も、大文字小文字、空白、ASCII の記号だけが違えば1人で出る。コマンドで、まとめた組を
印付きで確かめられる。

**Independent Test**: 対応表なしで、表記だけ違う担当者の課題を用意し、一覧で1人になり、コマンドの一覧に組が
印付きで出る。

### Tests for User Story 2(赤を確かめてから実装する)

- [ ] T016 [US2] `test/unit/assignee.test.ts`(T006 と同じファイルなので T006 の後)に、自動の組を書く。
  表示名は元の表記のコードポイント順で最小(UTF-16 順と違う例を含む)、同じ表記だけの組には印を付けない、
  `listPeople` の並び(対応表の人は `members` の順、自動の人は表示名の順、決まらない人は元の表記の順)、
  同じ表示名の別人は別の行(FR-004、FR-007、research R-03、R-04、R-09)
- [ ] T017 [US2] `test/property/assignee.property.test.ts`(T008 と同じファイルなので T008 の後)に、
  そろえた文字列が空になる表記が、他のどの表記とも組にならない性質(SC-006)と、自動の組の表示名が
  課題の順番で変わらない性質(FR-011)を足す
- [ ] T018 [P] [US2] `test/unit/quick-pick-text.test.ts` に、`$(` を `\$(` にする関数のテストを書く(FR-009、
  research R-08)
- [ ] T019 [P] [US2] `test/e2e/match-assignees/match-by-similar-name.test.ts` を書く。大文字小文字だけ違う表記が
  最初に見つかった表記(辞書順の最小)の1人で出る、ツールチップに元の表記とサービスが出る、コマンド
  「担当者の名寄せを見る」で人ごとの一覧が出て組に印が付く、対象が0件なら「名寄せする担当者がいません」と通知し、自動の組が0件でも対象があれば一覧が出る、`$(` を含む名前がアイコンにならず文字のまま出る、通信0回(FR-004、FR-007、FR-009、SC-003、
  SC-004、SC-007)

### Implementation for User Story 2

- [ ] T020 [US2] `src/core/assignee.ts` に、コードポイント単位で比べる関数(`Array.from` で分ける)と、
  `buildAssigneeIndex` の自動の組(`groups`)を足す。対象は全案件の保存済みの課題。そろえた文字列が空の表記は
  入れない。`resolve` は組の表示名と、元の表記が2種類以上のときだけ `tip`(元の表記とサービス)を返す
  (FR-004、research R-03、R-04)
- [ ] T021 [US2] `src/core/assignee.ts` に `listPeople(index)` を書く。対応表の人も含め、同一性は `member` なら番号、
  `auto` ならそろえた文字列、`unmatched` なら元の表記で決める(data-model.md の Person。research R-09)
- [ ] T022 [US2] `src/core/view-state.ts` で `assigneeTip` を決める。`src/webview/render.ts` で、`assigneeTip` を
  「担当」のセルの `title` 属性に入れる(`innerHTML` を使わない。FR-007、FR-009)
- [ ] T023 [US2] `src/extension/assignees-command.ts` に、QuickPick 用の文字の関数(`$(` を `\$(` にする。
  `label`、`description`、`detail` に通す)と、コマンド `taskMultiTracker.showAssignees` を書く。
  保存済みの控えと設定だけから `listPeople` を作り、対象(人)が0件なら QuickPick を出さず「名寄せする担当者がいません」を
  通知する(自動の組が0件でも一覧は出す)。選んでも何も起きない。通信しない(FR-007、research R-08、R-09)
- [ ] T024 [US2] `src/extension/activate.ts` に T023 のコマンドを登録する(T015 の後)

**Checkpoint**: 自動の比べ方とコマンドが動く。T016〜T019 が通る。

---

## Phase 5: User Story 3 - 決まらない担当者は別の人にする (Priority: P2)

**Goal**: 当てはまらない担当者は、元の表記のまま、他の人と混ざらずに出る。

**Independent Test**: どの表記とも合わない担当者を用意し、元の表記のまま別に出る。

### Tests for User Story 3(赤を確かめてから実装する)

- [ ] T025 [US3] `test/unit/assignee.test.ts`(T016 の後)に、決まらない担当者を書く。元の表記のまま、
  記号だけ・空文字・空白だけの表記は他と混ざらない(空どうしも別の人)、担当 `null` は `null`、全角の記号の違いは
  別の人(FR-005、FR-006、SC-006)
- [ ] T026 [P] [US3] `test/e2e/match-assignees/keep-unmatched-assignees-apart.test.ts` を書く。合わない担当者が
  元の表記のまま別に出る、記号だけの表記が他と混ざらない、担当なしは空のまま(FR-005、FR-006)

### Implementation for User Story 3

- [ ] T027 [US3] T025 が T020〜T021 の実装で通るか確かめ、通らない分だけ `src/core/assignee.ts` を直す。
  `resolve` は、索引にない表記と、そろえた文字列が空の表記を、切った元の表記のまま返す(FR-005)

**Checkpoint**: 3つのシナリオのすべてに E2E が1つずつある(SC-002)。

---

## Phase 6: Polish & Cross-Cutting Concerns

- [ ] T028 [P] `test/unit/`、`test/property/` のカバレッジを `pnpm run test:coverage` で確かめ、
  [docs/品質.md](../../docs/品質.md) のしきい値を満たす。足りない分を `assignee.ts` のテストで足す
- [ ] T029 `pnpm run format:check`、`lint`、`typecheck`、`test:coverage`、`package`、`test:e2e` を順に通す。
  合否は終了コードで決める。Markdown は markdownlint-cli2 を通す([quickstart.md](quickstart.md))
- [ ] T030 `pdd-verify` で製品モデル(`match-assignees` の3シナリオ)と実装を突き合わせる。食い違いは
  `product-model/` を書き換えず、人に聞く
- [ ] T031 #16 は merged で、plan.md と spec.md の Design Feedback の全行(1〜8行目)も merged になっている。残りは
  `/speckit.analyze` をもう一度動かす(AGENTS.md)

---

## Dependencies & Execution Order

- Setup(T001〜T002)→ Foundational(T003〜T005)→ US1 → US2 → US3 → Polish。
- US1 の T010〜T011 は `assignee.ts` を、T013 は `view-state.ts` を共有するので順番に行う。
- US2 は US1 の `assignee.ts`、`view-state.ts`、`render.ts` に足すので、US1 の後に行う。
  US3 は US2 の `assignee.ts` を使うので、US2 の後に行う(別のストーリーで同時に動かさない)。
- `test/unit/assignee.test.ts` と `test/property/assignee.property.test.ts` は、ストーリーをまたいで同じファイルに
  足すので、並行しない。
- 設計の PR(#16、plan.md 8行目)がマージされる前でも、実装はできる。機能の PR は、すべてマージされてからマージする。

### Parallel Opportunities

- Phase 2: T003、T004、T005
- US1 のテスト: T006、T007、T008、T009(T006 と T008 は別のファイル)
- US2 のテスト: T018、T019(T016、T017 は US1 のテストと同じファイルなので後で)
- US3 のテスト: T025 と T026

### Parallel Example: User Story 1

```text
Task: "normalizeKey と対応表の照合のユニットを test/unit/assignee.test.ts に書く"
Task: "readMembers の検査を test/unit/settings-members.test.ts に書く"
Task: "順番に依らない性質を test/property/assignee.property.test.ts に書く"
Task: "match-by-member-table の E2E を test/e2e/match-assignees/ に書く"
```

## Implementation Strategy

### MVP First(US1 だけ)

1. Phase 1〜2 を終える。
2. US1 を終える(対応表で名寄せ)。
3. T006〜T009 が通ることを確かめて止める。

### Incremental Delivery

1. US1(対応表)→ US2(自動の比べ方とコマンド)→ US3(決まらない担当者)の順に足す。
2. 各ストーリーの後に、lint、型、ユニット、E2E を通す。コミットは利用者の指示があるときだけ行う。

## Notes

- `product-model/`、`docs/`、constitution は実装中に書き換えない。食い違いを見つけたら止めて人に聞く。
- 製品のコードにテスト用の分岐を入れない(constitution IV)。
- 控え(`cache.json`)と `Task` は変えない(data-model.md)。
