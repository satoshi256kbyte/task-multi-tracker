# Feature Specification: プルリクエストとマージリクエスト(pull-requests)

**Feature Branch**: `002-pull-requests`

**Created**: 2026-12-23

**Status**: Draft

**Input**: User description: "002: GitHub のプルリクエストと GitLab のマージリクエストも取る。product-model/ のタスクの種類
(Kind)と、シナリオ switch-task-view/list-pull-requests-only を満たす。PR と MR は期限がないので、一覧にだけ出し、
ガントには出さない。"

製品が何をするかは [product-model/](../../product-model/product.md) が正である。作り方は
[docs/](../../docs/README.md) に従い、この文書には書かない。001 の実装
([specs/001-mvp-task-board](../001-mvp-task-board/spec.md))への追加で、001 の決まりは変えない。

## Clarifications

### Session 2026-12-23

- Q: プルリクエストとマージリクエストの担当者は、担当者(assignee)だけか、レビューを頼まれた人も含めるか?
  → A: 担当者(assignee)だけ。レビューを頼まれた人は含めない。 確定(2026-12-24、利用者の回答。推奨を採用)
  - Recommended: A / Options: A 担当者だけ、B レビュー依頼者も含める、C 担当者が空ならレビュー依頼者
- Q: 過去のマージ済みと閉じたものは、どこまで取るか?
  → A: 課題と同じ。初回と全部取り直しは全件、更新は前回以降に変わったものだけ。 確定(2026-12-24、利用者の回答。推奨を採用)
  - Recommended: A / Options: A 課題と同じ、B 直近90日に変わったものだけ、C 開いているものだけ
- Q: 一覧に、種類(課題、PR、MR)で絞り込む操作を付けるか?
  → A: 付けない。混ぜて並べ、種類は文字で見分ける。 確定(2026-12-24、利用者の回答。推奨を採用)
  - Recommended: A / Options: A 付けない、B 種類の絞り込みを付ける
- Q: ガントの案内の件数(n)に、マージ済みと閉じたものも含めるか?
  → A: 含める。一覧に出ているものすべてを数える(FR-010)。 確定(2026-12-24、利用者の回答。推奨を採用)
  - Recommended: A / Options: A すべて数える、B 完了していないものだけ数える
- Q: GitLab のマージリクエストの下書きは、何で判定するか?
  → A: API が返す下書きの項目だけ。題名の「Draft:」の文字では判定しない。 確定(2026-12-24、利用者の回答。推奨を採用)
  - Recommended: A / Options: A API の項目だけ、B 題名の接頭辞も見る

## User Scenarios & Testing *(mandatory)*

### User Story 1 - プルリクエストとマージリクエストを一覧で見る (Priority: P1)

利用者は、更新で GitHub のプルリクエストと GitLab のマージリクエストを取り、課題と混ぜて一覧で見る。
一覧では、種類が文字で分かり、マージ済みかどうかも分かる。

**Why this priority**: この機能の中心の価値。これだけで、課題だけでなくレビュー待ちも1つの画面で見張れる。

**Independent Test**: 課題とプルリクエストとマージリクエストを返す偽の API で更新し、一覧に3種類が混ざって並び、
種類と状態が文字で出ることを確かめる。

**Acceptance Scenarios**:

1. **Given** 課題とプルリクエストかマージリクエストのある案件, **When** 更新して一覧を選ぶ, **Then** 課題とプルリクエストと
   マージリクエストが混ざって並び、種類(「課題」「PR」「MR」)と状態が見える
   (`switch-task-view/list-pull-requests-only`)
2. **Given** マージ済みのプルリクエストかマージリクエストがある, **When** 一覧を見る, **Then** 「マージ済み」と出て、
   完了した課題と同じく後ろに並ぶ(`switch-task-view/list-pull-requests-only`)
3. **Given** 開いている下書きのプルリクエストかマージリクエストがある, **When** 一覧を見る, **Then** 状態が「draft」で出る
   (`switch-task-view/list-pull-requests-only`)
4. **Given** 閉じたプルリクエストかマージリクエストがある, **When** 一覧を見る, **Then** 完了と同じく後ろに並ぶ
   (`switch-task-view/list-pull-requests-only`)
5. **Given** 閉じた下書きのプルリクエストかマージリクエストがある, **When** 一覧を見る, **Then** 状態は「draft」でなく
   元の言葉の `closed` で出て、完了と同じく後ろに並ぶ(`switch-task-view/list-pull-requests-only`)

---

### User Story 2 - ガントチャートには課題だけを出す (Priority: P1)

利用者がガントチャートを選ぶと、課題だけが期間の棒で並ぶ。プルリクエストとマージリクエストは出ず、
その数と、一覧で見られることが伝わる。

**Why this priority**: 期限のないものでガントを埋めないことが、この機能の約束。

**Independent Test**: プルリクエストにマイルストーンの期限があっても、ガントに出ないことと、数の案内が出ることを確かめる。

**Acceptance Scenarios**:

1. **Given** 課題とプルリクエストかマージリクエストのある案件で一覧を見ている, **When** ガントチャートを選ぶ,
   **Then** 課題だけが棒で並び、「PR と MR は一覧に出ています(n件)」と伝わる
   (`switch-task-view/list-pull-requests-only`)
2. **Given** 見せている範囲にプルリクエストもマージリクエストもない, **When** ガントチャートを選ぶ, **Then** 案内は出ない
   (`switch-task-view/switch-between-gantt-and-list`)
3. **Given** サービスの印で GitHub を外している, **When** ガントチャートを選ぶ, **Then** 案内の件数は、見せているサービスの
   プルリクエストとマージリクエストだけを数える(`switch-task-view/hide-a-service`)

---

### User Story 3 - 全部取り直しでも、プルリクエストとマージリクエストを取る (Priority: P2)

利用者が全部取り直すを選ぶと、プルリクエストとマージリクエストも、課題と同じように取り直す。
取りきれないときは止まったところから続け、最後まで取れたときだけ、元で消えたものを外す。

**Why this priority**: 更新だけでは、消えたものが残る。001 の全部取り直しと同じ約束をそろえる。

**Independent Test**: GitLab で課題を取り終えたところで上限に届く偽の API で全部取り直しを2回行い、
2回目がマージリクエストの途中から続くことを確かめる。

**Acceptance Scenarios**:

1. **Given** 元で消えたマージリクエストが保存されている, **When** 全部取り直すを選ぶ, **Then** 消えたものが画面から消える
   (`refetch-all-tasks/refetch-every-task`)
2. **Given** GitLab の取得元が、課題とマージリクエストを合わせて1回の上限より多い, **When** 全部取り直すを2回選ぶ,
   **Then** 1回目は取れた分だけ新しくなり、2回目は課題かマージリクエストのどちらの途中だったかを覚えていて、
   そこから続く(`refetch-all-tasks/refetch-in-several-rounds`)
3. **Given** 1回目の取得が失敗した, **When** 全部取り直す, **Then** 保存したプルリクエストとマージリクエストは
   前回のまま残る(`refetch-all-tasks/keep-tasks-when-a-refetch-fails`)

---

### User Story 4 - 前の版の控えから移る (Priority: P3)

利用者が前の版(プルリクエストを持たない)の控えのある状態でこの機能を入れると、空の控えから始まり、
全部取り直すでそろう。

**Why this priority**: 一度きりの移行で、使う頻度は低いが、壊れた表示を出さないために必要。

**Independent Test**: 前の版の控えを置いて起動し、案件が「まだ一度も更新していない」状態になることを確かめる。

**Acceptance Scenarios**:

1. **Given** 前の版の控えがある, **When** 拡張機能を起動する, **Then** 控えを使わず、案件は「まだ一度も更新していない」状態になる
   (`view-project-tasks/view-a-project-never-refreshed`)

---

### Edge Cases

- プルリクエストとマージリクエストは、マイルストーンや Projects に日付があっても、開始日と期限を空にする。
  ガントには出ない([docs/外部API.md](../../docs/外部API.md#github))。
- GitHub の課題の取得は、プルリクエストも同じ呼び出しで返す。プルリクエストのために呼び出しを増やさない
  (FR-003)。
- GitHub の同じ番号の課題とプルリクエストは、同じ番号の並びを使うので重ならない。GitLab は別の番号の並びなので、
  課題(`#`)とマージリクエスト(`!`)で見分ける。
- Backlog には、プルリクエストに当たるものを取らない。Backlog はいつも課題として出る。
- GitHub Projects の取得元では、下書きの項目(DraftIssue)は除く。プルリクエストは出す。
- 同じプルリクエストが、リポジトリの取得元と Projects の取得元の両方から来たときは、1つにまとめる。
  まとめたあとも、タスクは取得元を1つだけ持つ(`updatedAt` が新しい方の取得元)。元のページを開く URL は、
  その1つの取得元のホスト、ポート、ユーザー情報の条件だけで照らす(FR-013)。
  状態の写し方は FR-005 の表で決まるので、どちらの取得元から来ても同じ値になる。
- 見せている範囲に、プルリクエストとマージリクエストしかないとき、ガントには棒がなく、案内だけが出る。
- 上限(20ページ)は、GitLab では課題とマージリクエストを合わせて数える(FR-006)。
- GitLab で課題は取れたが、マージリクエストの取得が失敗したときは、その取得元の失敗として扱い、課題も含めて
  前回の保存内容のまま残す(FR-006、FR-014)。

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: 各タスクは種類(課題、プルリクエスト、マージリクエスト)を持たなければならない。Backlog はいつも課題とする。種類の値は3つだけを許し、外れた値の控えは使わず、空から始める(FR-011)。
  ([docs/データ構造.md](../../docs/データ構造.md#共通のタスクtask)。
  `switch-task-view/list-pull-requests-only`)
- **FR-002**: 更新と全部取り直しで、GitHub のリポジトリの取得元はプルリクエストを、GitLab の取得元はマージリクエストを、
  課題と合わせて取らなければならない。マージ済みと閉じたものと下書きも取る。
  ([docs/外部API.md](../../docs/外部API.md#github)。`switch-task-view/list-pull-requests-only`)
- **FR-003**: GitHub は、課題とプルリクエストを返す1つの呼び出しから両方を取り、プルリクエストのための呼び出しを
  増やしてはならない。GitLab は、課題を取り終えてから、マージリクエストを取る。
  ([docs/外部API.md](../../docs/外部API.md)。`switch-task-view/list-pull-requests-only`)
- **FR-004**: GitHub Projects の取得元では、プルリクエストも取り、下書きの項目は除かなければならない。
  プルリクエストの状態は、FR-005 の表で、リポジトリの取得元と同じ値に写さなければならない。
  ([docs/外部API.md](../../docs/外部API.md#github-projects-の-url-のとき)。
  `switch-task-view/list-pull-requests-only`)
- **FR-005**: プルリクエストとマージリクエストの状態は、GitHub と GitLab で同じ規則とし、次の表のとおりにしなければ
  ならない。閉じたものとマージ済みは完了として扱う。閉じた下書きは `draft` にせず、`closed` のままとする。
  画面に出す状態は、既知の語(`opened`、`closed`、`locked`、`merged`、`open`、`draft`)だけとし、それ以外の値は
  そのまま出さず、固定の文字「不明」で出す(FR-012)。
  ([docs/外部API.md](../../docs/外部API.md)。`switch-task-view/list-pull-requests-only`)

  | 元の状態 | 下書きか | 出す状態 |
  | --- | --- | --- |
  | マージ済み(`merged_at` がある、`MERGED`、GitLab の `merged`) | どちらでも | `merged` |
  | 開いている(`open`、`OPEN`、GitLab の `opened`) | 下書き | `draft` |
  | 開いている(`open`、`OPEN`、GitLab の `opened`) | 下書きでない | `open`(GitLab は `opened`) |
  | 閉じた(`closed`、`CLOSED`、GitLab の `closed`) | どちらでも | `closed` |
  | GitLab の `locked` | どちらでも | `locked` |

- **FR-006**: GitLab の取得元は、課題とマージリクエストの両方を最後まで取れたときだけ、取りきれたものとして扱わなければ
  ならない。ページの上限は両方を合わせて数え、全部取り直しの続きは、どちらの途中かを覚えること。
  続きの種類は「課題」「マージリクエスト」の2つの語だけを許し、ページ番号は 1 から 20 の整数だけを許す。
  外れた値の控えは、版違いと同じく使わず、空から始める。
  ([docs/データ構造.md](../../docs/データ構造.md#控えcachejson)、[docs/外部API.md](../../docs/外部API.md#ページの上限と続き)。
  `refetch-all-tasks/refetch-in-several-rounds`)
- **FR-007**: プルリクエストとマージリクエストの開始日と期限は、いつも空にしなければならない。
  ([docs/データ構造.md](../../docs/データ構造.md#共通のタスクtask)。`switch-task-view/list-pull-requests-only`)
- **FR-008**: 一覧は、課題とプルリクエストとマージリクエストを混ぜて、種類と状態とともに見せなければならない。
  種類は文字で「課題」「PR」「MR」と出し、色だけに頼らない。状態が `merged` のものは「マージ済み」と出す。
  ([docs/画面構成.md](../../docs/画面構成.md#課題の画面)。`switch-task-view/list-pull-requests-only`)
- **FR-009**: 並び順は、docs/画面構成.md の「完了していないものが先、その中で期限が近い順、期限がないものは最後」に従い、
  この仕様では変えない。完了したもの、閉じたもの、マージ済みのものは、期限の有無にかかわらず、完了していないものより
  後ろに置く。完了したものどうしの順は問わない。
  ([docs/画面構成.md](../../docs/画面構成.md#課題の画面)。FR-005、FR-009 は docs/ のみが根拠で、product-model/ の
  シナリオには、まだ含まれない。Design Feedback を参照)
  (`switch-task-view/list-pull-requests-only`)
- **FR-010**: ガントチャートは、課題だけを出さなければならない。見せている範囲のプルリクエストとマージリクエストが
  1件以上あるときは、ガントの上に「PR と MR は一覧に出ています(n件)」と出す。n は、サービスの印で見せているものだけを数え、
  0件のときは案内を出さない。マージ済みと閉じたものも数える。
  ([docs/画面構成.md](../../docs/画面構成.md#課題の画面)。`switch-task-view/list-pull-requests-only`、
  `switch-task-view/switch-between-gantt-and-list`、`switch-task-view/hide-a-service`)
- **FR-011**: 控えの版を 2 に上げなければならない。版が違う控えは使わず、空から始め、案件は「まだ一度も更新していない」
  状態にする。([docs/データ構造.md](../../docs/データ構造.md#控えcachejson)。FR-021(001)を引き継ぐ。
  `view-project-tasks/view-a-project-never-refreshed`)
- **FR-012**: 外部から来る文字列(題名、状態、種類、取得元の名前など)は、すべて文字として表示し、書式や命令として解釈させてはならない。
  外部へは、取る操作だけを行い、プルリクエストとマージリクエストの作成、更新、マージ、削除はしない。
  ([constitution I、II](../../.specify/memory/constitution.md)、[製品モデルの限定事項](../../product-model/product.md)。
  `switch-task-view/list-pull-requests-only`、`open-original-task/open-a-task-in-its-service`)
- **FR-013**: プルリクエストとマージリクエストの題名を選んだとき、元のページを 001 と同じ条件(FR-009(001))で開かなければ
  ならない。1つにまとめたあとも、タスクは取得元を1つだけ持ち、URL はその取得元のホスト、ポート、ユーザー情報の条件で
  照らす。(`open-original-task/open-a-task-in-its-service`)
- **FR-014**: 001 の決まり(取りに行くのは更新と全部取り直しだけ、取得元の失敗は前回のまま残す、通信先とトークンの制限)は、
  プルリクエストとマージリクエストにも同じに適用しなければならない。
  (業務ルール `tasks-change-only-on-refresh`。`refresh-project-tasks/refresh-changed-tasks`、
  `refresh-project-tasks/keep-tasks-when-a-service-fails`、`refetch-all-tasks/refetch-every-task`)

### Key Entities

- **タスク**: 種類(課題、プルリクエスト、マージリクエスト)を持つ。プルリクエストとマージリクエストは、開始日と期限が空で、
  マージ済みか下書きかも状態で分かる。
- **控え**: 取得元ごとの保存内容。版 2 で種類を持ち、GitLab の続きは、課題かマージリクエストのどちらの途中かも持つ。

詳細は [product-model/entities/task.md](../../product-model/entities/task.md) を参照する。

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 課題、プルリクエスト、マージリクエストを返す偽の API で更新したあと、一覧に3種類が全件並び、
  種類の文字(課題、PR、MR)の欠けが0件である。
- **SC-002**: プルリクエストとマージリクエストにマイルストーンなどの期限があっても、ガントチャートに出るものが0件で、
  案内の件数が一覧の件数と一致する。
- **SC-003**: 一覧で、マージ済みと閉じたものがすべて、完了していないものより後ろに並ぶ。
- **SC-004**: GitHub のリポジトリの取得元で、プルリクエストのために増える呼び出しが0回である。
- **SC-005**: GitLab で上限に届いたあとの全部取り直しが、課題かマージリクエストのどちらの途中かを失わず、
  同じタスクを取り直さずに最後まで届く。
- **SC-006**: 前の版の控えで起動したとき、使われる控えの内容が0件で、画面が壊れない。
- **SC-007**: 製品モデルのシナリオ `switch-task-view/list-pull-requests-only` に、対応する自動の動作確認が1つある。
- **SC-008**: 表示の切り替えとサービスの絞り込みの間の外部への通信は0回のまま(001 の SC-002 を保つ)。

## Assumptions

- 下書きのプルリクエストとマージリクエストも出し、状態は `draft` とする(利用者の初期値の指定)。
- マージ済みと閉じたものも出し、完了と同じく後ろに並べる(利用者の初期値の指定)。
- 種類は色や印だけでなく、文字で出す(利用者の初期値の指定)。
- プルリクエストとマージリクエストの担当者は、担当者(assignee)だけとし、レビュー依頼者は含めない。名寄せは課題と同じ決まりに従う。
- 取りに行く範囲は、001 と同じく、設定した取得元だけで、取得元の追加の設定は要らない。
- 過去のマージ済みと閉じたものは、課題と同じ範囲で取る(件数や日数の追加の絞りはしない)。
- 一覧に種類での絞り込み操作は付けない。
- GitLab の下書きは、API の下書きの項目だけで判定する。
- 自動の定期更新、プルリクエストの書き戻し、レビューの状態や CI の結果の表示は対象外とする。
- 版 1 の控えは移行せず、利用者は更新か全部取り直しをやり直す。

## Design Feedback

| 変える先 | 節 | 中身 | 設計の PR | 状態 |
| --- | --- | --- | --- | --- |
| product-model/ | entities/task.md の Status、capabilities/switch-task-view | 下書き(draft)の状態と、閉じたものの並びのシナリオがない(FR-005、FR-009)。docs/ だけが根拠で、人の承認までは暫定。ガントの案内の件数をサービスの印で絞る振る舞い(`hide-a-service`、US2 シナリオ3)も足す | #17 | PR open |
| docs/ | 外部API.md の GitHub の Task 表(`status`) | `draft` を、開いているときだけにする(GitLab と同じ規則。FR-005) | #17 | PR open |
| docs/ | 外部API.md の GitHub Projects | `OPEN`、`CLOSED`、`MERGED`、`isDraft` から状態への写し方を、FR-005 の表で足す | #17 | PR open |
| docs/ | データ構造.md の控え | 続きの種類は2つの語だけ、ページ番号は 1 から 20 の整数だけ。外れたら使わない(FR-006) | #17 | PR open |
| docs/ | セキュリティ.md の表示の決まり | 題名だけでなく、状態、種類、取得元の名前も textContent で入れる。未知の状態は「不明」(FR-005、FR-012) | #17 | PR open |
| docs/ | データ構造.md の控え | 種類(`kind`)は3つの値だけ。外れたら控えを使わない(FR-001、FR-011) | #17 | PR open |
