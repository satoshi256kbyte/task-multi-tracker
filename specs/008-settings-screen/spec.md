# Feature Specification: 設定の画面(settings-screen)

**Feature Branch**: `008-settings-screen`

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description: "設定の画面(Webview)を足す。案件、トークンの割り当て、担当者の対応表を表の形で直し、
ユーザーの設定かこのフォルダーに保存する。トークンの値は扱わず、値があるかだけ見せる。"

製品が何をするかは [product-model/](../../product-model/product.md) が正である。作り方は
[docs/](../../docs/README.md) に従い、この文書には書かない。設計は、main にマージ済みの設計 PR #48、#49、#51、#54 である。
対象の画面は [settings](../../product-model/interfaces/editor-extension/screens/settings.md)、機能は
[edit-settings](../../product-model/capabilities/edit-settings/capability.md)、対象のシナリオは次の9つ(設計 PR #54 でマージ済み)。
id は、機能 `edit-settings` のものは `edit-settings/` を付けて書く。

- [open-the-settings-screen](../../product-model/capabilities/edit-settings/scenarios/open-the-settings-screen.md)
- [add-a-project-in-settings](../../product-model/capabilities/edit-settings/scenarios/add-a-project-in-settings.md)
- [assign-a-token-in-settings](../../product-model/capabilities/edit-settings/scenarios/assign-a-token-in-settings.md)
- [refuse-invalid-settings](../../product-model/capabilities/edit-settings/scenarios/refuse-invalid-settings.md)
- [save-settings-to-the-folder](../../product-model/capabilities/edit-settings/scenarios/save-settings-to-the-folder.md)
- [switch-the-save-target](../../product-model/capabilities/edit-settings/scenarios/switch-the-save-target.md)
- [edit-members-in-settings](../../product-model/capabilities/edit-settings/scenarios/edit-members-in-settings.md)
- [reload-settings-changed-outside](../../product-model/capabilities/edit-settings/scenarios/reload-settings-changed-outside.md)
- [confirm-a-new-token-destination](../../product-model/capabilities/refresh-project-tasks/scenarios/confirm-a-new-token-destination.md)
  (他の機能のシナリオ。フォルダーの設定の送り先の確認を扱う)

扱う物は、[project](../../product-model/entities/project.md)、
[token-assignment](../../product-model/entities/token-assignment.md)、[member](../../product-model/entities/member.md)。
決まりは [docs/画面構成.md](../../docs/画面構成.md#設定の画面)、[docs/セキュリティ.md](../../docs/セキュリティ.md#設定の画面)、
[docs/データ構造.md](../../docs/データ構造.md#設定settingsjson) にある。

## Clarifications

### Session 2026-12-24

どれも利用者が確定した(設計は PR #49 でマージ済み)。設定の画面を開く入口は、docs/画面構成.md の「コマンド」に
すでに決まりがあるので、質問にしない(FR-001)。

- Q: 両方の保存先に値があるとき、保存で選ばなかった保存先はどうするか? / Recommended: A(触らない) /
  Options: A 触らない。選んだ保存先だけ書き、画面にも選んだ保存先の中身だけ出す。B 両方に同じ内容を書く。
  → A: A [確定。設計は #49]
- Q: 担当者の対応表の名前の重なりと、同じ URL の頭の重なりは、保存を止めるか? / Recommended: A(止める) /
  Options: A 止める。案件と同じく、項目の横に理由を出す。B 保存は通し、読むときに上を残す。
  → A: A [確定。設計は #49]。名前の重なりは、読むときは上を残すだけなので、保存で断ると読むときと違う
  (Design Feedback 行1)
- Q: 編集中の環境変数の名前にも、「ある」「ない」を出すか? / Recommended: A(出さない) /
  Options: A 出さない。読み込んだ設定と保存した設定の名前の分だけ出し、編集中の名前には「保存すると分かります」と出す。
  B 出す。問い合わせのメッセージを足し、調べてよい名前の範囲を決める。
  → A: A [確定。設計は #49]。画面から届いた名前を調べてよい範囲を、読み込み済みの名前に限るため
  (docs/セキュリティ.md)。B にするなら設計 PR が必要
- Q: 初めて保存するときの「コメントと順番が失われる」知らせは、どの範囲で1回か? / Recommended: A /
  Options: A 保存先ごとに、画面を開いている間に1回。B 画面を開くたびに1回。C 拡張機能を使い始めてから1回。
  → A: A [確定。設計は #49]
- Q: 1度に値があるかを調べる環境変数の名前の数の上限は? / Recommended: A(200件) /
  Options: A 200件。超えたら、調べずに断る。B 上限なし。C 50件。
  → A: A [確定。設計は #49]

## User Scenarios & Testing *(mandatory)*

### User Story 1 - 設定の画面で案件を足して保存する (Priority: P1)

利用者は、設定の画面を開き、案件の表で行を足し、名前、キー、取得元の URL を入れて保存する。保存先は、利用者の設定か、
開いたフォルダーの設定から選ぶ。保存すると、案件の一覧に新しい案件が並ぶ。設定のファイルを手で書かなくてよい。

**Why this priority**: 設定のファイルの書き方を覚えずに案件を足せることが、この機能の目的である。

**Independent Test**: 設定が空の状態で画面を開き、案件を1つ足して保存し、設定に書かれたことと、案件の一覧に並ぶことを確かめる。
管理ツールへの通信がないことも確かめる。

**Acceptance Scenarios**:

1. **Given** 設定が空である, **When** 設定の画面を開き、案件を足して名前、キー、取得元の URL を入れて保存する,
   **Then** 選んだ保存先に案件が書かれ、案件の一覧に新しい案件が出る(`edit-settings/add-a-project-in-settings`)
2. **Given** 案件を足して保存した, **When** 案件の一覧を見る, **Then** 管理ツールへは取りに行かず、利用者が更新を押すまで
   課題は変わらない(`edit-settings/add-a-project-in-settings`、`business-rules/tasks-change-only-on-refresh`)
3. **Given** 案件がある, **When** 行を消す、上下に動かす、取得元を足す、GitHub Projects の URL に開始日と期限の項目名を入れて保存する,
   **Then** 保存した設定が、そのとおりになる(`edit-settings/add-a-project-in-settings`)
4. **Given** 保存していない変更がある, **When** 画面を閉じる, **Then** 閉じたあとに、保存していない変更があったことが
   知らされ、「開き直す」を選ぶと、閉じる前に入れた内容で開く(`edit-settings/add-a-project-in-settings`)

---

### User Story 2 - 間違った設定を保存しない (Priority: P1)

利用者が、形の違う URL や、ほかの案件と重なる名前かキーを入れて保存を押すと、何も書かれず、どの項目がどう違うかが、
その項目の横に出る。入れた内容は画面に残り、直してもう一度保存できる。

**Why this priority**: 間違った設定を保存すると、案件の一覧から案件が消えるなど、気づきにくい不具合になる。

**Independent Test**: 形の違う URL、重なる名前、重なるキー、長すぎる名前を入れて保存し、設定が変わらないことと、
項目の横の理由を確かめる。

**Acceptance Scenarios**:

1. **Given** 形の違う URL を入れた, **When** 保存を押す, **Then** 保存されず、その URL の横に、どう違うかが出る
   (`edit-settings/refuse-invalid-settings`)
2. **Given** ほかの案件と重なる名前かキーを入れた, **When** 保存を押す, **Then** 保存されず、その項目の横に理由が出る
   (`edit-settings/refuse-invalid-settings`)
3. **Given** 保存が断られた, **When** 画面を見る, **Then** 入れた内容が残っている。直してもう一度保存すると、保存できる
   (`edit-settings/refuse-invalid-settings`)
4. **Given** 案件に間違いがあり、トークンの割り当てと対応表は正しい, **When** 保存を押す, **Then** 3つのどれも書かれない
   (`edit-settings/refuse-invalid-settings`)

---

### User Story 3 - トークンの割り当てを直し、値があるかを見る (Priority: P1)

利用者は、トークンの割り当ての表で、URL の頭、サービス(空でもよい)、環境変数の名前を入れる。環境変数の名前の横に、
その環境変数に値が「ある」か「ない」かだけが、読み込んだ設定と保存した設定にある名前の分について出る。キーのある案件があれば、キーを付けた名前についても出る。
トークンの値は、画面に出ず、入れることもできない。

**Why this priority**: トークンの設定が合っているかを、値を見ずに確かめられることが、この画面の安全の土台である。

**Independent Test**: 値のある環境変数と、ない環境変数を用意し、行を足して「ある」「ない」を確かめる。値が画面にも
画面とのやり取りにも出ていないことを確かめる。

**Acceptance Scenarios**:

1. **Given** 環境変数に値がある, **When** その名前の行を足して保存する(または、そのような設定を読み込む), **Then** 名前の横に
   「ある」が出る。値は出ない(`edit-settings/assign-a-token-in-settings`)
2. **Given** 環境変数に値がない(空も含む), **When** その名前の行を足して保存する(または、そのような設定を読み込む),
   **Then** 「ない」が出る。保存する前の編集中の名前には、「保存すると分かります」と出る(`edit-settings/assign-a-token-in-settings`)
3. **Given** キーのある案件がある, **When** トークンの割り当ての表を見る, **Then** 行の下に、名前の後ろに `_<キー>` を付けた
   環境変数について、「ある」「ない」が並ぶ(`edit-settings/assign-a-token-in-settings`)
4. **Given** トークンの割り当ての表, **When** トークンの値を入れようとする, **Then** 値を入れる欄がない
   (`edit-settings/assign-a-token-in-settings`)
5. **Given** 画面から、読み込んだ設定にない名前(例: `AWS_SECRET_ACCESS_KEY`)について、値があるかの問い合わせが届く,
   **When** 拡張機能が受け取る, **Then** 調べずに断る(`edit-settings/assign-a-token-in-settings`)

---

### User Story 4 - 設定をこのフォルダーに保存する (Priority: P2)

利用者は、信頼したフォルダーを開き、保存先を「このフォルダー」にして保存する。設定はそのフォルダーの設定に書かれ、
利用者の設定は変わらない。フォルダーを開いていないときと、信頼していないフォルダーのときは、「このフォルダー」を選べない。

**Why this priority**: 案件をフォルダーごとに持ちたい利用者のためで、ユーザーの設定への保存(P1)だけでも使える。

**Independent Test**: 信頼したフォルダー、信頼していないフォルダー、フォルダーなしの3つで画面を開き、保存先の選べる範囲と、
書かれる場所を確かめる。

**Acceptance Scenarios**:

1. **Given** 信頼したフォルダーを開いている, **When** 保存先を「このフォルダー」にして保存する, **Then** そのフォルダーの設定に
   書かれ、利用者の設定は変わらない。案件の一覧は、フォルダーの設定の案件になる(`edit-settings/save-settings-to-the-folder`)
2. **Given** フォルダーを開いていない, **When** 保存先を見る, **Then** 「このフォルダー」は選べない(`edit-settings/save-settings-to-the-folder`)
3. **Given** 信頼していないフォルダーを開いている, **When** 保存先を見る, **Then** 「このフォルダー」は選べない
   (`edit-settings/save-settings-to-the-folder`)
4. **Given** フォルダーの設定に案件がある, **When** 画面を開く, **Then** 保存先は「このフォルダー」が選ばれ、その案件が出ている
   (`edit-settings/save-settings-to-the-folder`)
5. **Given** 保存していない変更がある, **When** 保存先を切り替える, **Then** 変更を捨ててよいかを聞かれ、了承すると、
   切り替えた保存先の今の中身に読み直される(`edit-settings/switch-the-save-target`)
6. **Given** 信頼していないフォルダーの設定に、案件、トークンの割り当て、担当者の対応表がある, **When** 画面を開く,
   **Then** フォルダーの設定は読まれず、保存先は「ユーザーの設定」で、ユーザーの設定の中身が出る
   (`edit-settings/save-settings-to-the-folder`)
7. **Given** 画面で、フォルダーの設定に新しい URL の頭のトークンの割り当てを保存した, **When** そのあとの最初の更新で、
   その URL の頭の取得元に取りに行く, **Then** 新しい送り先として、送る前の確認が出る(`edit-settings/save-settings-to-the-folder`、
   `refresh-project-tasks/confirm-a-new-token-destination`)
8. **Given** 保存先が「このフォルダー」で、ユーザーの設定にも案件がある, **When** 画面を見る, **Then** ユーザーの設定の案件は
   使われないことが、1行出ている(`edit-settings/switch-the-save-target`)

---

### User Story 5 - 担当者の対応表を直す (Priority: P2)

利用者は、担当者の対応表の表で、1行に1人、名前と表記(いくつでも)を入れて保存する。保存すると、一覧の担当者の名寄せに使われる。

**Why this priority**: 名寄せ(002)の対応表を、設定のファイルを書かずに直せる。案件の保存(P1)とは独立している。

**Independent Test**: 対応表に1人を足して保存し、設定に書かれたことと、一覧の担当者が1つにまとまることを確かめる。

**Acceptance Scenarios**:

1. **Given** 対応表が空である, **When** 名前と表記を入れて保存する, **Then** 選んだ保存先に書かれる(`edit-settings/edit-members-in-settings`)
2. **Given** 名前が空か、表記が1つもない行がある, **When** 保存を押す, **Then** 保存されず、その項目の横に理由が出る
   (`edit-settings/edit-members-in-settings`、`edit-settings/refuse-invalid-settings`)
3. **Given** 3つの表のうち対応表だけが空である, **When** 保存する, **Then** その保存先から対応表の設定が消える
   (`edit-settings/edit-members-in-settings`)

---

### User Story 6 - 外で設定が変わったときと、閉じるとき (Priority: P3)

利用者が設定のファイルを直接直したり、別のウィンドウで保存したりして、設定が外で変わることがある。画面に保存していない変更が
なければ、画面は自動で読み直す。あれば、「設定が外で変わりました」と出し、読み直すかどうかを選ばせる。

**Why this priority**: まれな場面だが、黙って上書きすると、利用者の変更が消える。

**Independent Test**: 画面を開いたまま設定を外から変え、変更のあるなしの2通りで、読み直しの動きを確かめる。

**Acceptance Scenarios**:

1. **Given** 保存していない変更がない, **When** 設定が外で変わる, **Then** 画面が新しい中身に読み直される(`edit-settings/reload-settings-changed-outside`)
2. **Given** 保存していない変更がある, **When** 設定が外で変わる, **Then** 「設定が外で変わりました」と出て、読み直すかを選べる。
   選ぶまで、入れた内容は消えない(`edit-settings/reload-settings-changed-outside`)
3. **Given** この保存先に、画面を開いてから初めて保存する, **When** 保存する, **Then** 設定のファイルのコメントと順番が、
   保存で失われることがあると、1回だけ知らせる。同じ保存先への2回目の保存では出ない(`edit-settings/add-a-project-in-settings`。
   このシナリオに近く、この知らせそのものを扱うシナリオはない)
4. **Given** 保存していない変更がない, **When** この画面から保存して、設定が変わる, **Then** 「設定が外で変わりました」は出ず、
   読み直しもしない(`edit-settings/reload-settings-changed-outside`)

---

### Edge Cases

- 案件がまだ1つもないときは、空の表と、足すボタンを出す。保存すると、案件の設定はその保存先から消える。
- 設定のファイルにすでに形の違う行があるとき、画面は、読める分を表に出し、形の違う行は、直せる形で出して理由を横に出す。
  黙って捨てない(FR-025)。
- 取得元の URL の末尾の `/issues` や `.git` など、読むときに外す部分は、画面でも同じ決まりで扱う。
- 同じ取得元が1つの案件の中で重なるときは、読むときと同じく1つにまとめる。間違いとはしない。
- トークンの割り当てで、サービスが空で、URL のホストがデフォルトにないとき(`service` が必須のとき)は、
  その行の横に理由を出す。
- 環境変数の名前が、英大文字、数字、`_` 以外を含むときは、保存せず、その項目の横に理由を出す。「ある」「ない」は調べない。
- 値のある環境変数を調べるのは、読み込んだ(または保存した)設定の名前と、その `_<キー>` 付きの名前だけ(FR-014)。それ以外の環境変数は調べない。
- 保存の途中で設定のファイルに書けなかったとき(権限、ファイルの壊れ)は、書けなかったことを画面に出し、入れた内容を残す。
  3つのうち一部だけが書かれた状態を、成功と見せてはならない。
- 画面を開いたまま、フォルダーを閉じる、信頼を取り消すと、保存先の「このフォルダー」は選べなくなる。
  その保存先で保存しようとしたら、断る。
- 入力に HTML や命令に見える文字があっても、文字として出し、保存した設定にも、そのまま文字として入る。
- 画面を2つ開こうとしても、1つだけにする。
- 足しただけで何も入れていない行は、読むときと同じ決まりで、必須の項目が空の間違いとして、保存を断る(黙って捨てない)。
- 保存を押してから結果が返るまでは、保存ボタンを押せなくし、二重に送らない。

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: 設定の画面は、1つだけ開けなければならない。すでに開いていれば、新しく開かず、前に出す。
  開く入口は、TreeView の上の「…」と、コマンドパレットの `taskMultiTracker.openSettings`(表示名「Task Multi Tracker:
  設定を開く」)の2つとする。([docs/画面構成.md](../../docs/画面構成.md#コマンド)、`edit-settings/open-the-settings-screen`)
- **FR-002**: 画面は、「案件」「トークンの割り当て」「担当者の対応表」の3つの部分を、1つの画面のタブで切り替えて見せなければならない。
  どれも、1行に1つの表の形で、足す、直す、消すことができる。([docs/画面構成.md](../../docs/画面構成.md#設定の画面)、
  `edit-settings/open-the-settings-screen`、`edit-settings/add-a-project-in-settings`、
  `edit-settings/assign-a-token-in-settings`、`edit-settings/edit-members-in-settings`)
- **FR-003**: 案件の表は、名前、キー(欄は常に出す。007 は main に入っている)、取得元の URL(いくつでも)を持ち、行を上下に動かせなければならない。
  GitHub Projects の URL には、開始日と期限の項目名も入れられる。値の決まり(長さ、文字、重なり、URL の形)は、
  設定のファイルから読むときと同じにする。([docs/データ構造.md](../../docs/データ構造.md#taskmultitrackerprojects)、
  `edit-settings/add-a-project-in-settings`)
- **FR-004**: トークンの割り当ての表は、URL の頭、サービス(空でもよい)、環境変数の名前、環境変数に値があるか
  (「ある」「ない」)を、1行に出さなければならない。入れるのは、最初の3つだけとする。「ある」「ない」を出すのは、
  読み込んだ設定と保存した設定にある名前の分だけとし、編集中の名前には「保存すると分かります」と出す(Clarifications)。値の決まりは、設定のファイルから
  読むときと同じにする。([docs/データ構造.md](../../docs/データ構造.md#taskmultitrackercredentials)、
  `edit-settings/assign-a-token-in-settings`)
- **FR-005**: 担当者の対応表の表は、名前と表記(いくつでも)を、1行に1人で持たなければならない。値の決まりは、設定のファイルから
  読むときと同じにする。ただし、`name` の重なりは、読むときは上を残すだけだが、保存では断る(読むときとの違い。
  Design Feedback 行1)。([docs/データ構造.md](../../docs/データ構造.md#taskmultitrackermembers)、`edit-settings/edit-members-in-settings`)
- **FR-006**: 画面の上の帯に、保存先(「ユーザーの設定」か「このフォルダー」)、保存ボタン、保存していない変更があるかの印を
  出さなければならない。「保存していない変更がある」とは、最後に読み込んだか保存した中身と、今の入力が違うことをいう。
  元の値に戻せば、印は消える。保存が成功したら、印を消し、「保存しました」と出す。([docs/画面構成.md](../../docs/画面構成.md#設定の画面)、
  `edit-settings/save-settings-to-the-folder`、`edit-settings/add-a-project-in-settings`)
- **FR-007**: 画面を開いたときの保存先は、今の案件が書かれている方にしなければならない。フォルダーを開いていて、信頼していて、
  そのフォルダーの設定に案件があれば「このフォルダー」、それ以外は「ユーザーの設定」とする。フォルダーを開いていないときと、
  信頼していないときは、フォルダーの設定を読まない。画面には、選んだ保存先の今の中身だけを出す。
  (`edit-settings/save-settings-to-the-folder`)
- **FR-008**: 「このフォルダー」は、フォルダーを開いていて、信頼しているときだけ選べなければならない。
  フォルダーを開いていないときと、信頼していないときは、選べないようにする。拡張機能の側でも、同じ条件で確かめ、満たさない
  保存先への保存は断る。([docs/セキュリティ.md](../../docs/セキュリティ.md#設定の画面)、`edit-settings/save-settings-to-the-folder`)
- **FR-009**: 保存先を切り替えたら、その保存先の今の中身に読み直さなければならない。保存していない変更があれば、
  先に、捨ててよいかを聞く。(`edit-settings/switch-the-save-target`)
- **FR-010**: 保存を押したら、拡張機能が、3つの設定を、設定のファイルから読むときと同じ検査で確かめなければならない。
  すべて通ったときだけ、選んだ保存先へ、3つとも書く。選んだ保存先だけを書き、もう一方の保存先は変えない。
  中身が空の設定は、その保存先から消す。(`edit-settings/add-a-project-in-settings`、`edit-settings/save-settings-to-the-folder`)
- **FR-011**: 検査に通らない項目が1つでもあるときは、3つのどれも書いてはならない。入れた内容は画面に残し、どの項目が
  どう違うかを、その項目の横に、文字で出す(色だけに頼らない)。直してから、もう一度保存できる。理由が出ているタブが見えていなくても気づけるよう、理由のあるタブの名前の横に、理由の数を文字で出す。
  理由の文は、項目の場所(`projects[1].sources[0]` など)と、違いの種類だけで作る。
  設定の値、URL のクエリ、URL のユーザー情報を入れてはならない。
  ([docs/画面構成.md](../../docs/画面構成.md#設定の画面)、[docs/セキュリティ.md](../../docs/セキュリティ.md)、
  `edit-settings/refuse-invalid-settings`)
- **FR-012**: 画面側の検査は、早く知らせるためだけとし、拡張機能の側の検査(FR-010)を、必ず通さなければならない。
  画面から届いた値は、信用しない。([docs/セキュリティ.md](../../docs/セキュリティ.md#設定の画面)、
  `edit-settings/refuse-invalid-settings`、[constitution I](../../.specify/memory/constitution.md))
- **FR-013**: トークンの値は、画面に出さず、画面から受け取ってはならない。画面に渡すのは、環境変数の名前ごとの
  「ある」「ない」(値が空でないか)だけとする。トークンの値、またはその一部を、画面、画面とのやり取り、ログ、
  エラーメッセージ、設定に入れてはならない。(`edit-settings/assign-a-token-in-settings`、
  [constitution I](../../.specify/memory/constitution.md)、[docs/セキュリティ.md](../../docs/セキュリティ.md#設定の画面))
- **FR-014**: 値があるかを調べる環境変数は、拡張機能が直近に読み込んだ(または保存した)設定にある名前と、その後ろに案件のキーを付けた名前
  (`_<キー>` 付き)だけにしなければならない。編集中の名前は調べない。画面から届いた名前がこの範囲の外なら、調べずに断る。
  1回に調べる名前は、200件までとし、超えたら、調べずに断る。
  キーを付けた名前は、トークンの割り当ての行の下に並べる。
  (`edit-settings/assign-a-token-in-settings`、[docs/画面構成.md](../../docs/画面構成.md#設定の画面))
- **FR-015**: 画面に出す文字は、HTML として解釈させず、文字として入れなければならない。入力欄の値は、そのまま値として入れる。
  (横断の決まりなので、一番近いシナリオ `edit-settings/add-a-project-in-settings` に載せる。
  [constitution I](../../.specify/memory/constitution.md))
- **FR-016**: 画面と拡張機能のやり取りは、課題の画面と同じ決まり(CSP、送り元の確認、決まった種類のメッセージだけ受ける)に従い、
  保存先は `global` と `workspace` の2つだけを受け付けなければならない。
  ([docs/セキュリティ.md](../../docs/セキュリティ.md#設定の画面)。横断の決まりなので、一番近いシナリオ
  `edit-settings/open-the-settings-screen` に載せる)
- **FR-017**: 保存したあとは、案件の一覧を作り直さなければならない。管理ツールへは、取りに行ってはならない。課題は、
  利用者が更新を押すまで変わらない。(`edit-settings/add-a-project-in-settings`、`business-rules/tasks-change-only-on-refresh`、
  [constitution III](../../.specify/memory/constitution.md))
- **FR-018**: 設定の画面は、外部のサービスへ通信してはならない。画面を開く、保存先を切り替える、保存するときも同じである。
  (`edit-settings/add-a-project-in-settings`、[constitution II、III](../../.specify/memory/constitution.md))
- **FR-019**: 保存していない変更があるときに画面を閉じたら、閉じたあとに、保存していない変更があったことを知らせ、
  「開き直す」を選べるようにしなければならない。開き直したときは、閉じる前に入れた内容で開く。(`edit-settings/add-a-project-in-settings`)
- **FR-020**: 設定が外で変わったとき、保存していない変更がなければ、画面を読み直さなければならない。あれば、
  「設定が外で変わりました」と出し、読み直すかどうかを選ばせる。選ぶまで、入れた内容を消してはならない。この画面からの保存で設定が変わったときは、外で変わったとは見なさず、
  読み直しも、「外で変わりました」も出してはならない。(`edit-settings/reload-settings-changed-outside`)
- **FR-021**: 初めて保存するときに、設定のファイルのコメントと書いてあった順番が、保存で失われることがあると、1回だけ知らせなければならない。1回の範囲は、保存先ごとに、設定の画面を開いている間(閉じて開き直すまで)とする。
  (一番近いシナリオ `edit-settings/add-a-project-in-settings` に載せる。この知らせそのものを扱うシナリオはない)
- **FR-022**: 設定のファイルに書けなかったときは、書けなかったことを画面に出し、入れた内容を残さなければならない。
  3つのうち一部だけが書かれた場合は、成功と見せず、`saveResult` の書けた設定の名前をもとに、どの設定が書かれたかを知らせる
  (Design Feedback 行4)。(`edit-settings/refuse-invalid-settings`)
- **FR-023**: 担当者の対応表の `name` の重なりは、保存を断る間違いとして扱わなければならない(読むときは上を残すだけ
  なので、読むときとの違い。Clarifications、Design Feedback 行1)。トークンの割り当ての同じ `urlPrefix` の重なりは、
  docs がすでに、同じ場所の中では形の違いとしているので、読むときと同じく間違いとして扱い、保存を断る。
  (`edit-settings/refuse-invalid-settings`、`edit-settings/edit-members-in-settings`)
- **FR-024**: フォルダーの設定に書いたトークンの割り当ては、書いたあとも、送る前の確かめ(新しい送り先の確認)の対象のままでなければならない。
  この画面で、その確かめを飛ばしてはならない。画面での保存を、新しい送り先を確かめ済みとする記録として使ってはならない
  (記録を作らず、更新しない)。([docs/セキュリティ.md](../../docs/セキュリティ.md#設定の画面)、
  `edit-settings/save-settings-to-the-folder`、`refresh-project-tasks/confirm-a-new-token-destination`、
  [constitution I](../../.specify/memory/constitution.md))
- **FR-025**: 設定にすでに形の違う行があるときは、画面は、その行の値を、生の値のまま表に出し、理由を横に出さなければならない。拡張機能が画面へ渡すときに、
  URL のクエリとユーザー情報は `***` に置き換える。形の違う行がある間は、保存を断る(FR-011)。黙って消してはならない。
  利用者が直すか、その行を消すと、保存できる。(`edit-settings/refuse-invalid-settings`。画面に渡す値は Design Feedback 行5)
- **FR-026**: 保存先が「このフォルダー」のとき、ユーザーの設定に案件か担当者の対応表があれば、「ユーザーの設定の案件
  (担当者の対応表)は、このフォルダーに案件(担当者の対応表)があるあいだは使われません」と、1行出さなければならない。
  トークンの割り当ては、両方を足し合わせて使うので、「ユーザーの設定の割り当ても使われます。『ある』『ない』は、この表の名前の分だけです」
  と出す。(`edit-settings/switch-the-save-target`。表示は Design Feedback 行6)

- **FR-027**: 画面のすべての操作(タブの切り替え、行の足す、消す、動かす、保存先の選択、保存)は、キーボードだけでできなければならない。
  入力欄には、読み上げの名前(`label` か `aria-label`)を付け、項目の横の理由は、その入力欄と結ぶ(`aria-describedby`)。
  タブは `role=tab` と `aria-selected` を持つ。行を足したら、その行の先頭の入力欄に移る。
  ([contracts/settings-ui.md](contracts/settings-ui.md)、[docs/画面構成.md](../../docs/画面構成.md) の他の画面の決まりと同じ。
  横断の決まり(読み上げとキーボード操作)なので、一番近いシナリオ
  `edit-settings/open-the-settings-screen` に載せる)
- **FR-028**: 画面から受け取る1つのメッセージの大きさには上限を置く(各表1,000行、1行の取得元と表記は1,000個、文字列は4,096文字。
  [research.md](research.md) R-06)。上限を超えた値は、保存を断り、画面でも「画面で扱える大きさを超えています」と出す。
  設定のファイルが上限を超えているときは、表に出さず、同じ1行を出す。(横断の決まり(大きさの上限)なので、一番近いシナリオ
  `edit-settings/refuse-invalid-settings` に載せる。[constitution I](../../.specify/memory/constitution.md))

### Key Entities

- **案件(project)**: 名前、キー、取得元の URL(いくつでも)。この画面は、設定の中の案件の一覧を直す。
- **トークンの割り当て(token-assignment)**: URL の頭、サービス、環境変数の名前、値があるか。値があるかは、保存せず、
  開くたびに調べる。トークンの値は持たない。
- **担当者の対応表の人(member)**: 名前と、サービスごとの表記(いくつでも)。
- **保存先**: 利用者の設定か、開いたフォルダーの設定。

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 設定が空の状態から、案件を1つ足して保存し、案件の一覧に並ぶまで、設定のファイルを開かずにできる。
- **SC-002**: 形の違う設定を入れて保存した場合の100%で、設定が1文字も変わらず、違う項目の横に理由が出る。
- **SC-003**: トークンの値が、画面、画面とのやり取り、ログ、設定に出る回数は0回である。「ある」「ない」の表示は、
  値のある環境変数と、ない環境変数のどちらでも合う(100%)。
- **SC-004**: 信頼していないフォルダーとフォルダーなしの場合の100%で、「このフォルダー」への保存ができない。
- **SC-005**: 画面を開く、保存先を切り替える、保存するときの外部サービスへの通信は0回である。
- **SC-006**: 保存したあと、選ばなかった保存先の設定の変更は0件である。
- **SC-007**: この機能が引く受け入れシナリオは9つである。うち8つは `edit-settings/` のシナリオ(`open-the-settings-screen`、
  `add-a-project-in-settings`、`assign-a-token-in-settings`、`refuse-invalid-settings`、`save-settings-to-the-folder`、
  `switch-the-save-target`、`edit-members-in-settings`、`reload-settings-changed-outside`)で、残る1つは
  `refresh-project-tasks/confirm-a-new-token-destination` である。シナリオごとに、対応する自動の動作確認(E2E)を1つ置き、
  `edit-settings/` の E2E の名前はシナリオの id にそろえる。閉じるときの動き(FR-019)は、シナリオ
  `edit-settings/add-a-project-in-settings` に含め、ユニットテスト(T022、T023)と、E2E(T024)で確かめる。

## Assumptions

- 007-project-tokens(案件の `key` と、`.vscode` でのトークンの割り当て)は main に入っている。この仕様は、`key` の決まりと、
  キーを付けた環境変数の名前を、docs/データ構造.md と 007 の実装のとおりと見る。キーの欄と、キーを付けた名前の表示は、常に出す(FR-003)。
- 対象は、案件、トークンの割り当て、担当者の対応表の3つの設定だけである。ほかの設定は、この画面では直さない。
- 設定の形、置き場所、制限モードの扱いは、docs/データ構造.md のとおりで、この機能では変えない。
- マルチルートのワークスペースでの「このフォルダー」は、`.code-workspace` の設定を指す(docs/データ構造.md の決まり)。
- トークンの値は、これまでどおり環境変数にだけ置く。この画面は、環境変数を作らず、書き換えない。
- 画面の見た目の細かい値(表の幅、色、並び)は、docs/画面構成.md に従い、plan で決める。
- 利用者は1人で、同じ設定を2つのウィンドウで同時に直す場面は、外で変わったときの動き(FR-020)で足りるとする。

## Design Feedback

*GATE: Every row must have a design PR before /speckit.tasks, and be merged before this feature's PR is merged.*

docs/ と product-model/ は、この機能の実装中は書き換えない。次は、見つけた隙間である。行1〜6は、設計 PR #49(マージ済み)で docs に書かれた。行7(製品モデルのシナリオ)は、設計 PR #54(マージ済み)で
シナリオ4つが足された(`open-the-settings-screen`、`edit-members-in-settings`、`reload-settings-changed-outside`、`switch-the-save-target`)。
`assign-a-token-in-settings` の Outcome も合わせてある。

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/ | データ構造.md「taskMultiTracker.members」、画面構成.md「設定の画面」 | 保存の検査で、`members` の `name` の重なりを断る間違いに入れる(読むときは上を残す。保存だけ厳しい)。`urlPrefix` の重なりは、docs の既存の決まり(形の違い)なので対象外 | #49 | merged |
| docs/、product-model/ | 画面構成.md「設定の画面」の「閉じるとき」、`edit-settings/scenarios/add-a-project-in-settings.md` の Outcome | 閉じたあとに、保存していない変更があったことを知らせ、開き直せることを書く。product-model の Outcome も同じ設計 PR で合わせる | #49 | merged |
| docs/ | 画面構成.md「設定の画面」の `settings` と `saveResult` | 保存先の中身を渡すときに、環境変数の名前ごとの「ある」「ない」を、読み込んだ設定と保存した設定の名前の分に限ることを書く(編集中の名前は「保存すると分かります」)。編集中の名前にも出したい場合は、問い合わせのメッセージと、調べてよい範囲を決める行を足す(質問の答えしだい) | #49 | merged |
| docs/ | 画面構成.md「設定の画面」の `saveResult` | 書き込みの途中で失敗したときのために、書けた設定の名前を足す | #49 | merged |
| docs/ | 画面構成.md「設定の画面」の `settings` | 形の違う行を、生の値(URL のクエリとユーザー情報は `***`)で渡すことと、形の違う行がある間は保存を断ることを書く | #49 | merged |
| docs/ | 画面構成.md「設定の画面」の「保存先」 | 「このフォルダー」を選んだときの、ユーザーの設定との関係(案件と対応表は足し合わせない、トークンの割り当ては足し合わせる)を、画面に1行出すことを書く | #49 | merged |
| product-model/ | `capabilities/edit-settings/scenarios/` | シナリオ4つ(`open-the-settings-screen`、`edit-members-in-settings`、`reload-settings-changed-outside`、`switch-the-save-target`)を足し、`assign-a-token-in-settings` の Outcome を「保存または読み込みのあとに出る」に合わせた | #54 | merged |
