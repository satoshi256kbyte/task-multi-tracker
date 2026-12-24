# Feature Specification: イナズマ線(lightning-line)

**Feature Branch**: `003-lightning-line`

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description: "lightning-line。課題の画面のガントチャートに、今日の縦線とイナズマ線を重ねる。
product-model/capabilities/switch-task-view のシナリオ see-delays-with-lightning-line と、docs/画面構成.md の
「課題の画面」にあるイナズマ線の決まり(完了と期限だけで位置を決める、遅れ n 日の文字、上の帯の切り替え、保存しない)を
実装する範囲を仕様にする。"

製品が何をするかは [product-model/](../../product-model/product.md) が正である。作り方は
[docs/](../../docs/README.md) に従い、この文書には書かない。対象のシナリオは
[see-delays-with-lightning-line](../../product-model/capabilities/switch-task-view/scenarios/see-delays-with-lightning-line.md)。
決まりは [docs/画面構成.md](../../docs/画面構成.md#課題の画面) と [docs/品質.md](../../docs/品質.md) にある。

## Clarifications

### Session 2026-12-24

- Q: 線を隠したとき、今日の縦線と「遅れ n 日」も隠すか? → A: 今日の縦線は残し、線と「遅れ n 日」を隠す
  (PROVISIONAL-UNCONFIRMED)
- Q: 「遅れ n 日」の n は、期限の日から今日までのカレンダーの日数でよいか? → A: そのとおり。土日や祝日は外さない
  (PROVISIONAL-UNCONFIRMED)
- Q: 一覧に切り替えているとき、線の切り替えは出すか? → A: ガントのときだけ操作できる(PROVISIONAL-UNCONFIRMED)
- Q: サービスの印で一部のサービスを隠しているとき、隠れたタスクは線に含めるか? → A: 含めない。ガントに出ている
  タスクだけを、ガントの行の順に結ぶ(PROVISIONAL-UNCONFIRMED)
- Q: 期限が、ガントの期間の始まりより前の遅れタスクの点は、どこに置くか? → A: 始まりの端(0%)に置く。
  n は実際の期限から数える(PROVISIONAL-UNCONFIRMED)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - ガントで遅れを一目で見る (Priority: P1)

利用者は課題の画面でガントチャートを選ぶ。今日の縦線と、各タスクの今日の時点の位置を上から順に結んだ線が、棒に重なる。
期限が今日より前で完了していないタスクで線が左に曲がり、棒の横に「遅れ n 日」と出る。

**Why this priority**: 遅れを見つけることが、この機能の目的である。

**Independent Test**: 完了、期限が今日以降の未完了、期限が今日より前の未完了のタスクを用意し、ガントを選んで、
線の曲がりと「遅れ n 日」を確かめる。外部への通信がないことも確かめる。

**Acceptance Scenarios**:

1. **Given** 期限が今日より前の未完了のタスクがある, **When** ガントチャートを選ぶ, **Then** 線がそのタスクで左に曲がり、
   棒の横に「遅れ n 日」と出る(`switch-task-view/see-delays-with-lightning-line`)
2. **Given** 完了したタスクと、期限が今日以降の未完了のタスクだけがある, **When** ガントチャートを選ぶ,
   **Then** 線は今日の縦線の上を通り、曲がらず、「遅れ」の文字は出ない(`switch-task-view/see-delays-with-lightning-line`)
3. **Given** 今日がガントの期間より後で、期限が期間内の遅れタスクがある, **When** ガントチャートを選ぶ, **Then** 今日の点は
   終わりの端に置かれ、「遅れ n 日」の n は実際の今日から数える(`switch-task-view/see-delays-with-lightning-line`)
4. **Given** 期限が今日より前の未完了のタスクが複数ある, **When** ガントチャートを選ぶ, **Then** 遅れが大きいタスクほど
   線が深く(左へ)曲がり、同じ期限の点は同じ位置になる(`switch-task-view/see-delays-with-lightning-line`)

---

### User Story 2 - 線の表示を切り替える (Priority: P2)

利用者は上の帯の「イナズマ線」で、線の表示を出したり隠したりする。パネルを開くたびに、線は表示された状態から始まる。

**Why this priority**: 棒だけを見たいときの邪魔を避けるためで、US1 のあとで足せる。

**Independent Test**: 切り替えを操作し、線と文字の表示が変わること、外部への通信がないこと、パネルを開き直すと
表示に戻ることを確かめる。

**Acceptance Scenarios**:

1. **Given** 線が表示されている, **When** 上の帯の「イナズマ線」を切り替える, **Then** 線と「遅れ n 日」が消え、
   棒と今日の縦線は残り、外部へ取りに行かない(`switch-task-view/see-delays-with-lightning-line`)
2. **Given** 線を隠したままパネルを閉じた, **When** パネルをもう一度開く, **Then** 線は表示されている
   (`switch-task-view/see-delays-with-lightning-line`)
3. **Given** 一覧に切り替えた, **When** ガントに戻す, **Then** 切り替えの状態のまま線が出る。一覧のあいだは線も切り替えも
   出ない(`switch-task-view/see-delays-with-lightning-line`)
4. **Given** 実在しない日付(`2026-13-45` など)の期限のタスクがある, **When** ガントチャートを選ぶ, **Then** そのタスクは
   線から外れ、`NaN` や 9999 を超える日数は出ない(`switch-task-view/see-delays-with-lightning-line`)

---

### Edge Cases

- 期限がないタスクは、ガントに出ないので、線にも含めない。
- 今日がガントの期間の外にあるときは、今日の位置を期間の端に置く。
- 今日と期限が同じ日のタスクは、遅れていない。線は曲がらない。
- 遅れているタスクが1件もないときは、線は今日の縦線の上だけを通り、「遅れ」の文字は出ない。
- タスクが1件もない、またはガントに出るタスクが0件のときは、線を描かない。
- プルリクエストとマージリクエストはガントに出ないので、線にも含めない。
- 一覧に切り替えたときは、線を出さない。ガントに戻すと、切り替えの状態のまま出る。
- 色が見えなくても遅れが分かるよう、遅れは文字で出す。
- サービスの印で隠したタスクは、ガントに出ないので、線にも含めない(Q4)。
- 期限がガントの期間の始まりより前の遅れタスクは、点を始まりの端(0%)に置く。n は実際の期限から数える(Q5)。

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: 課題の画面のガントチャートに、今日の縦線を重ねて出さなければならない。今日は、VS Code を動かしている PC の
  日付(時刻なしの `YYYY-MM-DD`)とし、描画のたびに取り直す。(`switch-task-view/see-delays-with-lightning-line`)
- **FR-002**: ガントチャートに、各タスクの今日の時点の位置を上から順に結んだ折れ線(イナズマ線)を、棒に重ねて出さなければ
  ならない。位置は、完了(正規化済みの `closed` が true、
  [docs/データ構造.md](../../docs/データ構造.md))と、期限だけで決める。進捗率は使わない。
  (`switch-task-view/see-delays-with-lightning-line`)
- **FR-003**: 完了したタスク(`closed` が true)と、期限が今日以降の未完了(`closed` が false)のタスクは、線を今日の縦線の上に置かなければならない(曲がらない)。
  (`switch-task-view/see-delays-with-lightning-line`)
- **FR-004**: 期限が今日より前の未完了(`closed` が false)のタスクは、線を期限の日の位置に置かなければならない。点の位置は、
  ガントの期間の中で期限の日が占める割合(%)とし、同じ期限なら同じ位置になる。遅れが大きいほど、左へ深く曲がる。
  (`switch-task-view/see-delays-with-lightning-line`)
- **FR-005**: 期限がないタスクと、プルリクエストとマージリクエストは、線に含めてはならない。
  (`switch-task-view/see-delays-with-lightning-line`)
- **FR-006**: 今日がガントの期間の外にあるときは、期間より前なら始まりの端、後なら終わりの端に置かなければならない。
  始まる日は、ガントの期間と、今日が期間の外かの判定にだけ使い、線の位置には使わない。各タスクの点は、いつも 0〜100% の中に収まる。
  完了したタスクの点は、いつも今日の縦線の上にある。結果は、タスクの順番を入れ替えても、タスクごとの点が変わらない
  ([docs/品質.md](../../docs/品質.md))。(`switch-task-view/see-delays-with-lightning-line`)
- **FR-007**: 遅れているタスク(期限が今日より前の未完了)の棒の横に、「遅れ n 日」と文字で出さなければならない。n は、
  期限の日から、端に寄せていない実際の今日までの日数とする。n の表示は 9999 を上限とする。色だけに頼らない。(`switch-task-view/see-delays-with-lightning-line`)
- **FR-008**: 上の帯に「イナズマ線」の切り替えを置き、線と「遅れ n 日」の表示を、出す、隠すで切り替えられなければならない。
  切り替えで、今日の縦線と棒は変えない。(`switch-task-view/see-delays-with-lightning-line`)
- **FR-009**: 切り替えは Webview の中だけで行い、外部サービスの API を呼んではならない。表示の状態は保存せず、パネルを
  開くたびに、線を表示した状態から始める。(`switch-task-view/see-delays-with-lightning-line`、
  [constitution III](../../.specify/memory/constitution.md))
- **FR-010**: 線と文字に使う値は、HTML として解釈させない(`textContent` で入れる)。日付は `YYYY-MM-DD` の形で実在する日だけを
  受け付け、受け付けない日付のタスクは、期限なしとして線から外す。線の座標と n は、数値に直して 0〜100% の範囲に収めた値
  だけを属性に入れ、`NaN` は出さない。
  ([constitution I](../../.specify/memory/constitution.md)、`switch-task-view/see-delays-with-lightning-line`)
- **FR-011**: 一覧を選んでいるときは線を出さず、ガントに戻すと切り替えの状態のまま出す。切り替えはガントのときだけ操作
  できる。ガントに出るタスクが0件のときは、線を描かない。(`switch-task-view/see-delays-with-lightning-line`)

### Key Entities

- **タスク**: 完了(`closed`)、始まる日、期限を使う。線の位置は、完了と期限だけで決まる。始まる日は、ガントの期間と、今日が期間の外かの
  判定にだけ使う。
- **イナズマ線**: 各タスクの今日の時点の位置を、上から順に結んだ折れ線。保存しない。

詳細は [product-model/entities/task.md](../../product-model/entities/task.md) を参照する。

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 期限が今日より前の未完了のタスクのすべてで、線が曲がり、「遅れ n 日」が出る。完了したタスクと、期限が
  今日以降のタスクでは、曲がりと「遅れ」の文字が0件である。
- **SC-002**: どんなタスクの組でも、すべての点は 0〜100% の中に収まり、完了したタスクの点は今日の縦線の上にある。
- **SC-003**: 線の切り替えと、パネルの開き直しの間に、外部サービスへの通信は0回である。
- **SC-004**: 線を隠してパネルを開き直したとき、線は毎回、表示された状態から始まる。
- **SC-005**: 製品モデルのシナリオ `switch-task-view/see-delays-with-lightning-line` の受け入れシナリオごとに、対応する自動の動作確認がある。

## Assumptions

- 対象は、001-mvp-task-board のガントチャートと上の帯である。ガントの棒、期間、並び順は変えない。
- 遅れの日数 n は、期限の日から今日までのカレンダーの日数とする(期限が昨日なら「遅れ 1 日」)。
- 今日の縦線は常に出し、切り替えるのは線と「遅れ n 日」の文字とする(Q1)。
- 切り替えの初期状態は、表示とする。
- 位置の計算は、ガントの位置の計算と同じく、ビジネスロジックとして単体で試せる。作り方は plan で決める。
- 設定、控え、API、取得の決まりは変えない。

## Questions (推奨の答えで進めた)

- Q1: 線を隠したとき、今日の縦線と「遅れ n 日」の文字も隠すか? → 推奨: 今日の縦線は残し、線と「遅れ n 日」を隠す
  (docs の「線の表示を切り替える」は線の話で、今日の縦線は含まれないと読んだ)。
- Q2: 「遅れ n 日」の n は、期限の日から今日までのカレンダーの日数でよいか? → 推奨: そのとおり(土日や祝日は数えから外さない)。
- Q3: 一覧に切り替えているとき、イナズマ線の切り替えは出すか? → 推奨: ガントのときだけ操作できる(一覧では線が出ないため)。

- Q4: サービスの印で隠したタスクは線に含めるか? → 推奨: 含めない。ガントに出ているタスクだけを行の順に結ぶ。
- Q5: 期限が期間の始まりより前の点は? → 推奨: 始まりの端(0%)に置く。n は実際の期限から数える。

## Design Feedback

| 変える先 | 節 | 中身 | 設計の PR | 状態 |
| --- | --- | --- | --- | --- |
| docs/ | 画面構成.md「課題の画面」 | 切り替えで隠すのは線と「遅れ n 日」で、今日の縦線は残すこと、n は期限の日から今日までのカレンダーの日数であること、切り替えはガントのときだけ操作できることを足す(Q1〜Q3) | 未作成 | proposed |
| docs/ | 画面構成.md「課題の画面」 | 今日が期間の外のときの端(前なら始まり、後なら終わり)、n は実際の今日から数えること、点の位置は期限の日の割合(%)であること、不正な日付は期限なしとして外すこと、n の表示上限(9999)を足す | 未作成 | proposed |
| docs/ | 画面構成.md「課題の画面」 | サービスの印で隠したタスクは線に含めないこと、期限が期間の始まりより前の点は始まりの端に置くことを足す(Q4、Q5) | 未作成 | proposed |
