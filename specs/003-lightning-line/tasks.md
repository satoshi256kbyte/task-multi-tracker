# Tasks: イナズマ線(lightning-line)

**Input**: [spec.md](spec.md)、[plan.md](plan.md)、[research.md](research.md)、[data-model.md](data-model.md)、
[contracts/lightning-line-ui.md](contracts/lightning-line-ui.md)、[quickstart.md](quickstart.md)

**Tests**: 憲章 IV と plan に従い、位置の計算はユニットとプロパティ、画面はシナリオ1つに E2E 1つ。先に書いて、失敗を確かめてから実装する。
製品のコードにテスト用の分岐は入れない。

**対象のシナリオ**: `switch-task-view/see-delays-with-lightning-line`(受け入れシナリオは US1-1〜4、US2-1〜4)

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別ファイルで、未完了のタスクに依存しない
- 合否は終了コードで決める(`if 検査 >log 2>&1; then ...`)

## Phase 1: Setup

- [x] T001 作業ブランチ `003-lightning-line` で、plan の Design Feedback の3行すべてに設計の PR(#25)があることを
      `specs/003-lightning-line/plan.md` で確かめる。無ければ止めて人に聞く

---

## Phase 2: Foundational(すべてのストーリーの前提)

**Purpose**: 不正な日付で `NaN` が出ないようにする(research R-03、FR-010)

- [x] T002 `test/unit/gantt.test.ts` に、実在しない日付(`2026-13-45`、`2026-02-30`、`abc`)の期限と始まる日が「日付なし」として扱われ、
      期間 `from`/`to` に `NaN` が入らないテストを足し、失敗を確かめる
- [x] T003 `src/core/gantt.ts` に、`YYYY-MM-DD` の形で `Date` に直して同じ文字に戻る日だけを実在とする検査を足し、`dayNumber` の手前で使う。
      受け付けない日付は null と同じ扱いにする。`dayNumber` と検査は `lightning.ts` から使えるよう export する(T002 が通る)
- [x] T004 [P] `test/property/gantt.property.test.ts` に、不正な日付が混ざっても `from`/`to` と棒の位置に `NaN` が出ない性質を足す

**Checkpoint**: 既存のガントのテストも通る(`pnpm run test:coverage`)

---

## Phase 3: User Story 1 - ガントで遅れを一目で見る (P1) 🎯 MVP

**Goal**: 今日の縦線、イナズマ線、「遅れ n 日」をガントに出す(FR-001〜FR-007、FR-010)

**Independent Test**: 完了、期限が今日以降の未完了、期限が今日より前の未完了を用意し、ガントで線の曲がりと「遅れ n 日」を見る

### Tests for User Story 1(先に書いて失敗を確かめる)

- [x] T005 [P] [US1] `test/unit/lightning.test.ts` に例のテストを書く: 完了と期限が今日以降は `on-time`、
      今日より前の未完了は `late` で `lateDays` が期限から今日までのカレンダー日数、期限なしと不正な日付は `none`、今日と同じ日は遅れなし、
      今日が期間の前後なら `todayPercent` が 0 か 100 で `lateDays` は実際の今日から数える(US1-3)、
      期限が期間の始まりより前は `percent` 0(Q5。通常の入力では起きないので、期間の `from` を直接渡して確かめる)、
      期間なし(`from` が null)は `points` が空、`kind` ごとの `percent` は日の中心で測る(research R-01)
- [x] T006 [P] [US1] `test/property/lightning.property.test.ts` に3つの性質を書く: 各点が 0〜100% に収まる、
      完了したタスクの点は `todayPercent` と同じ、タスクの順番を入れ替えてもタスクごとの点が変わらない。
      入力は `test/helpers/arbitraries.ts` を使う(必要なら今日と不正な日付を作る生成器をここに足す)
- [x] T007 [P] [US1] `test/unit/webview-render.test.ts` に jsdom の描画テストを足す: ガントに `gantt-today` と
      `lightning-line`(`polyline` の座標が数値だけ、`NaN` なし)が出る、遅れの行に `lightning-late` が `遅れ n 日` の文字で出る、完了と期限が今日以降だけなら文字が出ない、
      n が 9999 を超えるときの文字、値が HTML として解釈されない(`innerHTML` を使わない)、サービスの印で隠した行は線に含まれない(Q4)、ガントに出るタスクが0件なら線を描かない、期限なし(`none`)の行は線の座標に入らない(前後の点をそのまま結ぶ)
- [x] T008 [US1] `test/e2e/switch-task-view/see-delays-with-lightning-line.test.ts` に、US1-1、US1-2、US1-4 の E2E を書く。
      ファイルは1つ、テストの名前はシナリオ id にし、中で複数の確認をする(docs/品質.md の「1シナリオに1テスト」)。
      期限は実行日からの相対で作る(research R-02)。遅れのタスクで線が曲がり「遅れ n 日」が出ること、完了と期限が今日以降だけなら曲がらず文字が出ないこと、遅れが大きいほど深く曲がることを確かめる。
      `test/e2e/support/fixture.ts` のやり方に従い、偽の API だけに接続する

### Implementation for User Story 1

- [x] T009 [US1] `src/core/lightning.ts` を新規に作る。`lightning(today, tasks, layout)` が `LightningLine`(`todayPercent`、
      `points` の `kind`/`percent`/`lateDays`)を返す純粋な関数にする。時計を読まない。型と決まりは [data-model.md](data-model.md) のとおり。
      `percent` は 0〜100 に収め、`lateDays` は 1 以上の整数にする(T005、T006 が通る)
- [x] T010 [US1] `src/webview/render.ts` の `ganttChart` に、今日の縦線 `gantt-today`(チャート全体の `gantt-track` の列に重ねる `div`)、
      チャート全体に重ねる1つの SVG の `polyline`(クラス `lightning-line`、`viewBox` は横 0〜100・縦は行数、`preserveAspectRatio="none"`)、
      遅れの行の `lightning-late`(`遅れ n 日`)を足す。描画のたびに `new Date()` の PC の年月日を `YYYY-MM-DD` にして `lightning` へ渡す。
      値は `textContent` と数値の属性だけで入れ、`innerHTML` と文字列の連結で HTML を作らない。入力は `applyFilter` を通した後のタスクの列(R-05)。
      ガントに出るタスクが0件なら何も描かない(T007 が通る)
- [x] T011 [US1] `webview/index.html` の `<style>` に、今日の縦線、線、「遅れ n 日」の色を VS Code のテーマの色
      (`var(--vscode-...)`)で足す。明るい、暗いのどちらでも読めること、色だけに頼らず文字でも出すこと(FR-007)を
      確かめる(T008 が通る)

**Checkpoint**: US1 が単独で動く。線は常に表示される

---

## Phase 4: User Story 2 - 線の表示を切り替える (P2)

**Goal**: 上の帯の「イナズマ線」で、線と「遅れ n 日」を出し入れする(FR-008、FR-009、FR-011)

**Independent Test**: 切り替えで線と文字が消え、今日の縦線と棒が残ること、通信が0回なこと、パネルを開き直すと線が出ること

### Tests for User Story 2(先に書いて失敗を確かめる)

- [x] T012 [P] [US2] `test/unit/webview-render.test.ts` に足す: `lightning-toggle` がガントのときだけ出る、
      押すと `lightning-line` と `lightning-late` が消え `gantt-today` と棒が残る、状態が文字で分かる、一覧に切り替えても戻しても状態が保たれる、
      新しい状態を受けて描き直しても状態が保たれる、`mountBoard` を作り直すと表示に戻る、切り替えで `postMessage` が呼ばれない
- [x] T013 [US2] `test/e2e/switch-task-view/see-delays-with-lightning-line.test.ts` に US2-1、US2-2、
      US2-3 を足す: 切り替えで線と文字が消え今日の縦線が残ること、偽の API への通信が0回なこと、パネルを開き直すと線が出ること、一覧では線も切り替えも出ず、
      ガントに戻すと状態のまま出ること(T008 と同じファイルなので、続けて書く)

### Implementation for User Story 2

- [x] T014 [US2] `src/webview/render.ts` の `mountBoard` に、真偽値 `showLine`(初期値 true、保存しない)と、
      上の帯の `lightning-toggle` ボタンを足す。ガントのときだけ出し、押すと反転して描き直す。
      `showLine` が false のとき `lightning-line` と `lightning-late` を出さない。`gantt-today` は残す。
      `postMessage` を足さない([contracts/lightning-line-ui.md](contracts/lightning-line-ui.md)、T012 と T013 が通る)

**Checkpoint**: US1 と US2 がどちらも動く

---

## Phase 5: Polish と品質ゲート

- [x] T015 [P] `stryker.config.json` の `mutate` に `src/core/lightning.ts` を足し、`pnpm run test:mutation` を実行して、
      生き残った変異を確かめる(テストの足りない所を直す)。実行の時間と空きメモリに注意し、重ければ人に知らせる
- [x] T016 [P] `test/unit/lightning.test.ts` で、
      US2-4(実在しない日付で `NaN` と 9999 超の日数が出ない)と US1-3 が受け入れシナリオに対応する名前になっていることを確かめる(SC-005)
- [x] T017 [US2] 受け入れシナリオ(US1-1〜4、US2-1〜4)のそれぞれに、対応するテストがあることを `quickstart.md` の表と見比べる。足りなければテストを足す(SC-005)
- [x] T018 品質ゲートを通す。`pnpm run format:check`、`pnpm run lint`、`pnpm run typecheck`、`pnpm run test:coverage`、
      `pnpm run package`、`pnpm run test:e2e` と、Markdown は `npm run -s lint:md`。
      合否は終了コードで決める([quickstart.md](quickstart.md)、[docs/品質.md](../../docs/品質.md#品質ゲート))
- [x] T019 `git status --short` で、想定外の生成物(`reports/`、`.vscode-test/` など)が残っていないことを確かめる。作った一時ファイルは消す
- [x] T020 PR を出す前に `pdd-verify` で、製品モデルのシナリオ `see-delays-with-lightning-line` と実装を突き合わせる。
      食い違いは止めて人に聞く(`product-model/` は書き換えない)

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 → Phase 3(US1)→ Phase 4(US2)→ Phase 5
- T003 は T002 の後。T009 は T003、T005、T006 の後。T010 は T009 と T007 の後。T011 は T010 と T008 の後
- T014 は T010 の後(同じ `render.ts` なので並列にしない)。T013 は T008 の後(同じファイル)
- US2 は US1 の描画に切り替えを足すので、US1 の後に行う
- Phase 5 は、US1 と US2 の後

### Parallel Opportunities

- T004 は T002、T003 と別ファイルで並べられる
- T005、T006、T007 は別ファイルで並べられる(T008 は偽の API とパネルの準備を使うので、先に単独で書く)
- T012 は T007 と同じファイルなので、T007 の後
- T015、T016 は並べられる

## Implementation Strategy

### MVP First

1. Phase 1〜2: 日付の検査
2. Phase 3(US1): 位置の計算、描画、E2E。ここで止めて確かめる
3. Phase 4(US2): 切り替えを足す
4. Phase 5: 変異テスト、品質ゲート、`pdd-verify`

### 注意

- `product-model/`、`docs/`、constitution は書き換えない。食い違いは止めて人に聞く
- 拡張機能側、控え、API、メッセージの型は変えない
- コミットは人の指示があったときだけ
