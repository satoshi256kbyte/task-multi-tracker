# Feature Specification: 案件ごとのトークンと、.vscode の設定(project-tokens)

**Feature Branch**: `007-project-tokens`

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description: "案件ごとのトークンと、設定を .vscode でも書けるようにする。案件の key のある案件は、環境変数の名前の後ろに
_<キー> を付けたものを先に探す。キーのある案件の控えを分ける。projects、credentials、members をワークスペースの設定(.vscode、
.code-workspace)にも書けるようにし、制限モードではワークスペースの設定を使わない。ワークスペースの credentials が新しい
「ホストと環境変数の組」へ送る前に、モーダルで確かめる。"

製品が何をするかは [product-model/](../../product-model/product.md) が正である。作り方は [docs/](../../docs/README.md) に従い、
この文書には書かない。対象のシナリオは次の4つ。

- [refresh-with-a-project-token](../../product-model/capabilities/refresh-project-tasks/scenarios/refresh-with-a-project-token.md)
- [confirm-a-new-token-destination](../../product-model/capabilities/refresh-project-tasks/scenarios/confirm-a-new-token-destination.md)
- [view-projects-of-a-folder](../../product-model/capabilities/view-project-tasks/scenarios/view-projects-of-a-folder.md)
- [ignore-projects-of-an-untrusted-folder](../../product-model/capabilities/view-project-tasks/scenarios/ignore-projects-of-an-untrusted-folder.md)

決まりは [docs/データ構造.md](../../docs/データ構造.md)(設定、環境変数、案件ごとのトークン、控え)と
[docs/セキュリティ.md](../../docs/セキュリティ.md#設定の置き場所と理由)(設定の置き場所と理由、新しい送り先の確かめ)にある。
設計は main にマージ済みの PR #45 と #47 である。

## Clarifications

### Session 2026-12-24

- Q: 案件の `key` を変えたり消したりしたとき、古い控えの項目はどうするか? → A: 古い項目は、docs/データ構造.md の控えの決めどおり、
  次に控えを保存するとき、どの案件も使っていなければ消す。画面には出さない。控えの版は上げない
  (この機能の前には `<キー>@<取得元のキー>` の項目がなく、読み違えないため)
- Q: 「送る」を選んだ組は、どこまで覚えるか? → A: そのワークスペース(フォルダー)だけで覚える。別のフォルダーでは、
  また確かめる(docs/セキュリティ.md の決めどおり)
- Q: `_<キー>` 付きの環境変数が空の文字列のときは? → A: ないものとして扱い、元の名前の環境変数を使う(利用者が確定(設計は #49))。
  docs/データ構造.md に書かれた
- Q: README の「ワークスペースに書いても使われません」の説明は? → A: この機能で直す。書ける場所と、制限モードで使われないことを書く

### Session 2026-12-24 (clarify 2)

- Q: 「送らない」(閉じる)のとき、送らなかった通知は何回出すか? / Recommended: 組ごとに1回(その組を使う取得元の名前をまとめて出す)
  / Options: A 組ごとに1回、B 取得元ごとに1回 → A: A(利用者が確定(設計は #49))
- Q: ダイアログの返事を待っている間に、ワークスペースの設定が変わったら? / Recommended: その更新は、始めた時点の設定で最後まで行い、
  変わった設定は次の更新から使う / Options: A 始めた時点の設定で続ける、B 更新を中止する → A: A(利用者が確定(設計は #49))
- Q: 「送る」で覚えた組を、利用者が取り消す手段は作るか? / Recommended: この機能では作らない(設定の組を消せば使われなくなる。
  取り消しの画面は 008 で扱う) / Options: A 作らない、B コマンドを作る → A: A(利用者が確定(設計は #49))

## User Scenarios & Testing *(mandatory)*

### User Story 1 - 案件ごとのトークンで更新する (Priority: P1)

利用者は、取引先ごとに別のトークンを持つ。案件に `key`(例: `ACME`)を付け、環境変数 `GITHUB_TOKEN_ACME` を用意する。
その案件で更新を押すと、各取得元は、そのキーのトークンがあればそれで、なければ共通のトークン(`GITHUB_TOKEN`)で取る。

**Why this priority**: 同じサービスに、案件ごとに別の権限のトークンを使いたいという、この機能の目的である。

**Independent Test**: 同じ GitHub のリポジトリをキーなしの案件と `ACME` の案件に入れる。環境変数を2つ用意し、偽の API が
受け取ったトークンを、案件ごとに確かめる。

**Acceptance Scenarios**:

1. **Given** `ACME` の案件と `GITHUB_TOKEN_ACME`, `GITHUB_TOKEN` がある, **When** その案件で更新を押す,
   **Then** GitHub の取得元は `GITHUB_TOKEN_ACME` のトークンで取る(`refresh-with-a-project-token`)
2. **Given** `_ACME` 付きの環境変数がない取得元がある, **When** 更新を押す, **Then** 共通の環境変数のトークンで取る
   (`refresh-with-a-project-token`)
3. **Given** 同じ取得元をキーなしの案件と `ACME` の案件に入れている, **When** それぞれで更新を押す,
   **Then** 控えが分かれ、それぞれの画面にそれぞれのトークンで取った課題が出て、混ざらない(`refresh-with-a-project-token`)
4. **Given** `credentials` で `BACKLOG_API_KEY_OTHER` を決めた Backlog の取得元がある, **When** `ACME` の案件で更新を押す,
   **Then** `BACKLOG_API_KEY_OTHER_ACME` を先に探し、なければ `BACKLOG_API_KEY_OTHER` を使う(`refresh-with-a-project-token`)
5. **Given** どちらの環境変数もない, **When** 更新を押す, **Then** 探した2つの名前だけを通知に出し、値は出さない。
   その取得元は取りに行かない(`refresh-with-a-project-token`)

---

### User Story 2 - 案件の設定を .vscode にも書く (Priority: P1)

利用者は、案件のリポジトリの `.vscode/settings.json` か `.code-workspace` に、`projects`、`credentials`、`members` を書く。
信頼したフォルダーを開くと、そのフォルダーの案件が並ぶ。

**Why this priority**: チームで案件の設定を共有し、リポジトリごとに案件を切り替えるために必要である。

**Independent Test**: ユーザーの設定とワークスペースの設定の両方に案件、対応表、割り当てを書き、案件の一覧、対応表、
送るトークンを確かめる。

**Acceptance Scenarios**:

1. **Given** ワークスペースの設定に `projects` がある, **When** 信頼したフォルダーを開く, **Then** 案件の一覧には、
   ワークスペースの案件だけが並び、ユーザーの設定の案件は出ない(`view-projects-of-a-folder`)
2. **Given** ワークスペースの設定に `projects` がない, **When** フォルダーを開く, **Then** ユーザーの設定の案件が並ぶ
   (`view-projects-of-a-folder`)
3. **Given** ワークスペースの設定に `members` がある(ない), **When** 担当者を名寄せする,
   **Then** ワークスペースの対応表だけを使う(なければユーザーの対応表を使う)(`view-projects-of-a-folder`)
4. **Given** ユーザーとワークスペースの両方に `credentials` がある, **When** 更新を押す, **Then** 2つを足し合わせて使い、
   一番長い `urlPrefix` の行を使う。同じ `urlPrefix` が両方にあれば、ワークスペースの行を使う(`view-projects-of-a-folder`)
5. **Given** マルチルートのワークスペースを開く, **When** 設定を読む, **Then** `.code-workspace` の設定を使い、
   各フォルダーの `.vscode/settings.json` のこの3つは使わない(`view-projects-of-a-folder`)
6. **Given** フォルダーを開いている, **When** 信頼したとき、またはこの3つの設定が変わったとき, **Then** 案件の一覧を作り直す
   (`view-projects-of-a-folder`、`ignore-projects-of-an-untrusted-folder`)

---

### User Story 3 - 信頼していないフォルダーの設定を使わない (Priority: P1)

利用者が、案件を書いた `.vscode` のある、信頼していないフォルダー(制限モード)を開く。そのフォルダーの案件、割り当て、
対応表は使われず、管理ツールへも取りに行かない。案件の一覧には、ユーザーの設定の案件が並ぶ。

**Why this priority**: 他人が書いた設定で、トークンが別のホストへ送られるのを防ぐ、安全の土台である。

**Independent Test**: 制限モードで、ワークスペースの設定に案件を書き、ユーザーの設定の案件だけが並ぶこと、外への通信が
ないことを確かめる。信頼したあとに、ワークスペースの案件に切り替わることも確かめる。

**Acceptance Scenarios**:

1. **Given** 制限モードで、ワークスペースの設定に案件、割り当て、対応表がある, **When** 開く, **Then** それらを使わず、
   ユーザーの設定の分を使う(`ignore-projects-of-an-untrusted-folder`)
2. **Given** 制限モードである, **When** 更新を押す, **Then** ワークスペースの設定の案件を使って管理ツールへ取りに行かない
   (`ignore-projects-of-an-untrusted-folder`)
3. **Given** 制限モードで開いたフォルダーがある, **When** フォルダーを信頼する, **Then** ワークスペースの設定の案件に切り替わる
   (`ignore-projects-of-an-untrusted-folder`、`view-projects-of-a-folder`)

---

### User Story 4 - 新しい送り先へ送る前に確かめる (Priority: P1)

利用者は、フォルダーの設定の `credentials` が、自分の設定にない「ホストと環境変数の組」へトークンを送ろうとするとき、
送る前に確かめを受ける。ダイアログは、どの環境変数のトークンをどのホストへ送るかを示す。トークンの値は出ない。

**Why this priority**: 信頼したフォルダーでも、設定が書き換えられるとトークンが別のホストへ出るおそれがあるため。

**Independent Test**: ワークスペースの `credentials` に新しい組を書き、更新を押してダイアログの文を確かめる。
「送る」「送らない」「閉じる」のそれぞれで、通信の有無と、次の更新での動きを確かめる。

**Acceptance Scenarios**:

1. **Given** ワークスペースの `credentials` に、ユーザーの設定とデフォルトにない組がある(新しい組は、ホストと実際に送る環境変数の名前で決める), **When** 更新を押す,
   **Then** 送る前に、モーダルのダイアログで「このフォルダーの設定は、環境変数 {名前} のトークンを {ホスト} に送ります。
   送りますか」と確かめる。トークンの値は出さない(`confirm-a-new-token-destination`)
2. **Given** ダイアログが出ている, **When** 「送る」を選ぶ, **Then** 取りに行き、その組をそのフォルダーで覚える。次からは聞かない
   (`confirm-a-new-token-destination`)
3. **Given** ダイアログが出ている, **When** 「送らない」を選ぶか、閉じる, **Then** その取得元は取りに行かず、送らなかったことを
   通知する。覚えず、次の更新でまた聞く(`confirm-a-new-token-destination`)
4. **Given** 覚えた組がある, **When** ワークスペースの設定で組が変わる, **Then** 新しい組として、また聞く
   (`confirm-a-new-token-destination`)
5. **Given** ワークスペースの行の組(ホストと実際に送る環境変数の名前)が、ユーザーの設定かデフォルトにもある, **When** 更新を押す, **Then** 聞かずに取る
   (`confirm-a-new-token-destination`)
6. **Given** `_<キー>` 付きの環境変数を使う, **When** 取る, **Then** 元の名前の環境変数と同じホストにだけ送る
   (`refresh-with-a-project-token`、`confirm-a-new-token-destination`)
7. **Given** 1回の更新で、同じ新しい組を使う取得元が3つある, **When** 更新を押す, **Then** その組について聞くのは1回だけで、
   答えを、その更新の間は3つ全部に使う。「送らない」のときも、その更新の間は聞き直さない(`confirm-a-new-token-destination`)
8. **Given** ワークスペースの `projects` に、デフォルトの割り当て(例: `*.backlog.com`)に当てはまる新しいホストの取得元がある,
   **When** 更新を押す, **Then** そのホストは、ワークスペースの設定だけが理由でトークンの送り先になるため、送る前に確かめる。
   覚えるのは、ワイルドカードではなく実際のホストである(`confirm-a-new-token-destination`)
9. **Given** ダイアログを出す, **When** 文を作る, **Then** {名前} は、実際に送る環境変数の名前(`_<キー>` 付きを使うなら
   `GITHUB_TOKEN_ACME`)で、{ホスト} は、URL を解析したあとのホスト名(punycode のまま、省略しない)とポートである。
   覚える組も、実際のホストと実際の環境変数の名前で、`key` が変わったら新しい組として、また聞く(`confirm-a-new-token-destination`)

---

### Edge Cases

- 案件の `key` は、英大文字、数字、`_` で1〜32文字とし、案件どうしで重ならない。形が違うときは、その案件を出さず、通知する。
- `key` のない案件どうしは、これまでどおり控えを共有する。
- `credentials` にもデフォルトにもないホストの取得元は、取りに行かず、設定が足りないと通知する。
- 設定の検査の通知には、設定の値、URL のクエリ、ユーザー情報、トークンを入れない。環境変数は名前だけを出す。
- ワークスペースの `projects` が空の配列のとき、それは「ある」ものとして扱い、ユーザーの設定の案件は使わない(`workspaceValue` の有無で見分ける)。
- `members` が配列でないときは、対応表を空として扱う。
- 制限モードで、ワークスペースの設定に新しい組があっても、確かめのダイアログは出さない(その設定を使わないため)。
- 確かめのダイアログを閉じたことは「送らない」と同じで、トークンも通信も出さない。
- 案件の `key` を変えたり消したりしたとき、古い `<キー>@<取得元のキー>` の控えは使わない。どの案件も使っていなければ、
  次に控えを保存するときに消える(docs の決め)。
- 「送らない」の通知は、組ごとに1回で、その組を使う取得元の名前をまとめて出す。
- 確かめの返事を待つ間に設定が変わっても、その更新は始めた時点の設定で最後まで行う。
- 確かめるホストの表示が長すぎるとき(253文字を超える)は、確かめずに「送らない」と同じ扱いにする。

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: `key` のある案件の取得元は、決まりで選んだ環境変数の名前の後ろに `_<キー>` を付けた環境変数を先に探し、
  あればそれを、なければ元の名前の環境変数を使わなければならない。空の文字列はないものとして扱う(Design Feedback の DF-1、#49 でマージ済み)。
  ([docs/データ構造.md](../../docs/データ構造.md#案件ごとのトークン)、`refresh-with-a-project-token`)
- **FR-002**: 同じ画面(案件)の中では、どの取得元も、その案件のキーで探さなければならない。`key` のない案件は、
  `_<キー>` を探さず、これまでどおりの環境変数だけを使う。(`refresh-with-a-project-token`)
- **FR-003**: `_<キー>` 付きの環境変数のトークンは、元の名前の環境変数と同じホストにだけ送らなければならない。送り先は、
  `credentials` とデフォルトだけで決める。(`refresh-with-a-project-token`、[docs/セキュリティ.md](../../docs/セキュリティ.md#設定の置き場所と理由)、
  [constitution I](../../.specify/memory/constitution.md))
- **FR-004**: 探した環境変数がどれもないときは、その取得元を取りに行かず、探した名前(`_<キー>` 付きと元の名前の両方)だけを
  通知に出さなければならない。トークンの値、その一部を、画面、ログ、通知、控えに出してはならない。
  (`refresh-with-a-project-token`、[constitution I、II](../../.specify/memory/constitution.md))
- **FR-005**: `key` のある案件の取得元の控えは、項目のキーを `<案件のキー>@<取得元のキー>` にして、案件ごとに分けなければならない。
  `key` のない案件は、取得元ごとに共有する。全部取り直すは、この控えの単位で行う。控えの版は上げない。
  どの案件も使っていない項目は、docs の決めどおり、次に控えを保存するときに消す。
  ([docs/データ構造.md](../../docs/データ構造.md#控えcachejson)、`refresh-with-a-project-token`)
- **FR-006**: `taskMultiTracker.projects`、`taskMultiTracker.credentials`、
  `taskMultiTracker.members` は、`scope` を `window` にし、
  ユーザーの設定と、ワークスペースの設定(`.vscode/settings.json`、`.code-workspace`)のどちらにも書けなければならない。
  ([docs/データ構造.md](../../docs/データ構造.md#設定の置き場所)、`view-projects-of-a-folder`)
- **FR-007**: `projects` と `members` は、ワークスペースの設定にあればそれだけを使い(足し合わせない)、なければユーザーの設定を使う。
  あるかないかは `getConfiguration().inspect()` の `workspaceValue` で見分ける。(`view-projects-of-a-folder`)
- **FR-008**: `credentials` は、ユーザーの設定の行とワークスペースの設定の行を足し合わせ、`urlPrefix` が一番長い行を使う。
  同じ `urlPrefix` が両方にあれば、ワークスペースの行を使う。この足し合わせと優先順位は、docs だけにある内部の決めで、
  製品モデルには書かない(Design Feedback の DF-4、#49 でマージ済み)。同じ場所の中で同じ `urlPrefix` が2つあるときだけ、形の違いとして
  通知する。(`view-projects-of-a-folder`)
- **FR-009**: マルチルートのワークスペースでは、`.code-workspace` の設定を使い、各フォルダーの `.vscode/settings.json` の
  この3つは使ってはならない。(`view-projects-of-a-folder`)
- **FR-010**: 制限モード(信頼していないフォルダー)では、ワークスペースの `projects`、`credentials`、`members` を使わず、
  ユーザーの設定の分を使わなければならない。`capabilities.untrustedWorkspaces` を `limited` にし、`restrictedConfigurations` に
  この3つを入れる。ワークスペースの設定の案件で、管理ツールへ取りに行ってはならない。
  (`ignore-projects-of-an-untrusted-folder`、[constitution I](../../.specify/memory/constitution.md))
- **FR-011**: ワークスペースを信頼したときと、この3つの設定が変わったときは、案件の一覧を作り直さなければならない。
  (`ignore-projects-of-an-untrusted-folder`、`view-projects-of-a-folder`)
- **FR-012**: 組は、ホストと、実際に送る環境変数の名前(`_<キー>` 付きを使うならその名前)で決める。ワークスペースの
  `credentials` の行か、ワークスペースの `projects` の取得元のホストが理由で決まった組が、ユーザーの設定の `credentials` と
  デフォルトだけでは出てこない組なら、初めて送る前に、モーダルのダイアログで確かめなければならない。ユーザーの設定にも
  デフォルトにも当てはまる組は、聞かない。文は
  「このフォルダーの設定は、環境変数 {名前} のトークンを {ホスト} に送ります。送りますか」とし、トークンの値は出さない。
  {ホスト} は、URL を解析したあとのホスト名(punycode のまま、省略しない)とポートで出す。253文字を超えるときは、確かめずに
  「送らない」と同じ扱いにする。(Design Feedback の DF-2、DF-3、DF-5)
  (`confirm-a-new-token-destination`、[docs/セキュリティ.md](../../docs/セキュリティ.md#設定の置き場所と理由))
- **FR-013**: 「送る」を選んだ組は、そのワークスペースで覚え(`workspaceState`)、次からは聞かない。覚えるのは、ワイルドカードの
  一致ではなく、実際のホストと実際の環境変数の名前である。設定や `key` で組が変わったら、新しい組として、また聞く。
  1回の更新では、組ごとに1回だけ聞き、答えをその更新の間は同じ組の取得元すべてに使う。(`confirm-a-new-token-destination`)
- **FR-014**: 「送らない」を選んだか、ダイアログを閉じたときは、その取得元を取りに行かず、送らなかったことを通知する。
  覚えず、次の更新でまた聞く(同じ更新の中では聞き直さない)。トークンは、確かめの前に外へ送ってはならない。(`confirm-a-new-token-destination`)
- **FR-015**: 設定の検査の通知は、案件の名前と項目の名前(または `members[2].name` のような場所)だけで文を作り、設定の値、
  URL のクエリ、ユーザー情報を入れてはならない。画面の文字は文字として出す(`textContent`)。
  (対応する製品モデルのシナリオはない。`edit-settings` の `refuse-invalid-settings` とも、この機能の4つのシナリオとも結びつかない。
  既存の振る舞いの再確認で、決めは [docs/セキュリティ.md](../../docs/セキュリティ.md)、[constitution I](../../.specify/memory/constitution.md))
- **FR-017**: 案件の `key` は、英大文字、数字、`_` で1〜32文字とし、案件どうしで重ならなければならない。形が違う案件は一覧に出さず、
  案件の名前と項目の名前だけで通知する(値は入れない)。(対応する製品モデルのシナリオはない。`edit-settings` の `refuse-invalid-settings` の
  既存の振る舞いの確認で、決めは [docs/データ構造.md](../../docs/データ構造.md#案件ごとのトークン))
- **FR-016**: README の「案件の設定」は、ワークスペースの設定にも書けること、`projects` と `members` はワークスペースにあれば
  それだけを使うこと、`credentials` は足し合わせること、制限モードではワークスペースの設定を使わないこと、
  新しい送り先は送る前に確かめること、案件ごとのトークンの環境変数の名前(`_<キー>`)を、利用者の言葉で書かなければならない。
  「ワークスペースに書いても使われません」の文は直す。
  (`confirm-a-new-token-destination`、`refresh-with-a-project-token`、`view-projects-of-a-folder`)

### Key Entities

- **案件**: 名前、`key`(なくてもよい)、取得元を持つ。`key` は案件のトークンと控えを選ぶ。
  [product-model/entities/project.md](../../product-model/entities/project.md) を参照する。
- **トークンの割り当て**: `urlPrefix`、`service`、`tokenEnv`。ユーザーの設定とワークスペースの設定にある。
  [product-model/entities/token-assignment.md](../../product-model/entities/token-assignment.md) を参照する。
- **担当者の対応表(members)**: [product-model/entities/member.md](../../product-model/entities/member.md) を参照する。
- **確かめ済みの組**: 利用者が「送る」と選んだ、実際のホストと、実際に送る環境変数の名前の組。ワークスペースごとに覚える。値は持たない。

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: キーのある案件の更新で、取得元の 100% が、その案件のキーのトークン(なければ共通のトークン)で取られる。
  別の案件のトークンで取られるものは0件である。
- **SC-002**: 同じ取得元を2つの案件に入れたとき、課題が案件の間で混ざるものは0件である。
- **SC-003**: 制限モードで、ワークスペースの設定の案件、割り当て、対応表が使われるものは0件で、
  そのための管理ツールへの通信は0回である。
- **SC-004**: ユーザーの設定にもデフォルトにもない新しい組(ワークスペースの `projects` のホストが理由のものを含む)へのトークンの送信は、確かめを受けるまで0回である。
  トークンの値が、ダイアログ、通知、ログ、控えに出ることは0件である。
- **SC-005**: US1〜US4 の受け入れシナリオのすべて(23件)に、自動の動作確認が1つ以上ある。
- **SC-006**: 同じ組で「送る」を選んだあとの2回目以降の更新で、ダイアログが出る回数は0回である。

## Assumptions

- 対象は、001 の設定の読み込み、トークンの選び方、控え、002 の対応表の読み込みである。設定の画面は 008 の範囲で、ここでは変えない。
- 006(取得の上限の扱い)は main に入っている。この機能は、その内容(上限の扱い、呼び出し数の出力)を変えない。
- 制限モードの扱いは、VS Code の `restrictedConfigurations` に任せる。拡張機能の側では、使う設定の読み分けを `inspect()` で行う。
- 確かめのダイアログは、ワークスペースの `credentials` の組だけが対象で、ユーザーの設定の組には出さない。
- 古い控えの項目は、この機能の前にはキー付きの項目がないため、版を上げずに読める。使われなくなった項目は、
  docs の決めどおり、次に控えを保存するときに消える。

## Design Feedback

設計(`docs/`、`product-model/`)に足りない点を、次の表にまとめた。設計の PR #49 は main にマージ済みである。DF-4 は docs の内部の決めで、製品モデルは変えない。
plan の前に、すべての行に設計の PR 番号が入っていることを確かめる。

| ID | 変える先 | 節 | 中身 | 設計の PR | 状態 |
| --- | --- | --- | --- | --- | --- |
| DF-1 | docs/データ構造.md | 案件ごとのトークン | 環境変数が空の文字列のときは、ないものとして扱う | #49 | merged |
| DF-2 | docs/セキュリティ.md | 設定の置き場所と理由 | 確かめの対象を、ワークスペースの `projects` で新しく送り先になるホストにも広げる。覚えるのは実際のホスト | #49 | merged |
| DF-3 | docs/セキュリティ.md | 設定の置き場所と理由 | 組は、ホストと実際に送る環境変数の名前(`_<キー>` 付き)で決め、`key` が変わったら新しい組として聞く。ダイアログの {名前} も実際の名前 | #49 | merged |
| DF-4 | product-model/ の view-projects-of-a-folder か token-assignment | 振る舞い | `credentials` の足し合わせと、一番長い `urlPrefix`、同じなら workspace を使う優先順位。製品の振る舞いでなければ、docs の内部の決めと明記する | #49 | merged |
| DF-5 | docs/セキュリティ.md | 新しい送り先の確かめ | 1回の更新では組ごとに1回だけ聞く。ホストは punycode のまま、ポートつき、省略せずに出す。253文字を超えたら確かめずに送らない | #49 | merged |
