# Feature Specification: MVP 課題ボード(mvp-task-board)

**Feature Branch**: `001-mvp-task-board`

**Created**: 2026-12-22

**Status**: Draft

**Input**: User description: "MVP: 案件ごとに Backlog、GitHub、GitLab の課題をまとめて見る VS Code 拡張機能。
product-model/ の5つの Capability と11のシナリオ、業務ルール tasks-change-only-on-refresh をすべて満たす。"

製品が何をするかは [product-model/](../../product-model/product.md) が正である。作り方は
[docs/](../../docs/README.md) に従い、この文書には書かない。

## Clarifications

### Session 2026-12-22

すべて利用者の回答で確定した(2026-12-22)。

- Q: 全部取り直しで、ページの上限に届いて取りきれなかった取得元の課題は、前回の内容で残すか、取れた分で置き換えるか?
  → A: 確定(2026-12-22、利用者の回答)。上限まで取れた分を入れ、まだ取れていない課題は前回の内容のまま残す。
  「まだある、もう一度押す」と伝え、次に押したときは止まったところから続ける。最後まで取りきれたときに、
  元のサービスで消えた課題を外す。続きがずれないよう、全部取り直しは古い順に取る。
  (options: A 前回の内容で残す / B 取れた分で置き換える / C 取れた分を足し、消えた課題の判定はしない)
- Q: サービスを隠す設定(`hide-a-service`)は、パネルを閉じたり VS Code を開き直したりしたあとも残すか?
  → A: 確定(2026-12-22、利用者の回答)。残さない。パネルを開くたびに全サービスを出す。
  (options: A 残さない / B 開き直しまで残す / C 案件ごとに保存する。A を選んだ)
- Q: 設定から消えた案件の、保存した課題はどうするか?
  → A: 確定(2026-12-22、利用者の回答)。案件の一覧には出さず、次に更新か全部取り直しで控えを保存するときに、
  その案件だけが使っていた取得元の保存した課題を消す。
  (options: A 残す / B 次の保存で消す / C 利用者に聞く。B を選んだ)
- Q: 全部取り直すは、押したとき確認を出すか?
  → A: 確定(2026-12-22、利用者の回答)。確認なしで始める。取れなかった取得元は前回のまま残るので、失うものがない。
  (options: A 確認なし / B 確認する)
- Q: 同じ取得元を複数の案件が使っているとき、一方の案件で更新した内容は、もう一方の案件の画面にも反映されるか?
  → A: 確定(2026-12-22、利用者の回答。A を選んだ)。反映される。保存した課題は取得元ごとに1つで、
  更新はその取得元の保存内容を新しくするため。最後に取った時刻も取得元ごとに共通とする
  ([docs/データ構造.md](../../docs/データ構造.md))。
  (options: A 反映される / B 案件ごとに別々に保存する)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - 案件の課題を、保存した内容で見る (Priority: P1)

利用者は案件の一覧から案件を選び、Backlog、GitHub、GitLab の課題を1つの画面で、決まった[並び順](../../docs/画面構成.md#課題の画面)で見る。
外部サービスには取りに行かず、前回取った内容を出す。

**Why this priority**: 製品の中心の価値であり、これだけでも見張り台として使える。

**Independent Test**: 取得済みの内容を用意し、案件を選んで、3サービスの課題が決まった並び順で並ぶことと、外部への通信が
ないことを確かめる。

**Acceptance Scenarios**:

1. **Given** 取得済みの案件がある, **When** 案件の名前を選ぶ, **Then** 全サービスの課題が混ざって決まった並び順で並び、
   最後に取った時刻が分かる(`view-project-tasks/view-all-services-of-a-project`)
2. **Given** 案件の下に複数のサービスがある, **When** サービスを1つ選ぶ, **Then** そのサービスの課題だけが
   見え、画面のサービスの印を付けると、他のサービスの課題が表示に足される(`view-project-tasks/view-one-service-of-a-project`)
3. **Given** まだ一度も更新していない案件がある, **When** その案件を選ぶ, **Then** 外部へは取りに行かず、
   空の画面と更新を押すよう伝える文が出る(`view-project-tasks/view-a-project-never-refreshed`)
4. **Given** 同じサービスに取得元が複数ある, **When** サービスの下の取得元を1つ選ぶ, **Then** その取得元の課題だけが
   見え、サービスの印は出ず、「案件の全部を見る」を選ぶと案件全体の課題に戻る
   (`view-project-tasks/view-one-connection-of-a-project`)

---

### User Story 2 - 更新で変わった課題だけを取る (Priority: P1)

利用者が更新を押すと、案件の取得元から前回以降に変わった課題だけを取り、保存した内容に反映する。
一部の取得元が失敗しても、他は新しくなる。

**Why this priority**: 課題が新しくなる唯一の通常経路であり、US1 の中身を作る。

**Independent Test**: 返事を差し替えた3つの取得元で更新し、変わった課題だけが入れ替わることと、
1つを失敗させたときに前回の内容が残ることを確かめる。

**Acceptance Scenarios**:

1. **Given** 案件に3つの取得元がある, **When** 更新を押す, **Then** 変わった課題が新しい内容になり、
   変わっていない課題は残り、最後に取った時刻が新しくなる(`refresh-project-tasks/refresh-changed-tasks`)
2. **Given** 取得元の1つが認証か通信で失敗する, **When** 更新を押す, **Then** その取得元の課題は前回の
   内容のまま残り、他は新しくなり、失敗した取得元と、トークンの期限切れかどうかが伝わる
   (`refresh-project-tasks/keep-tasks-when-a-service-fails`。
   429 は製品モデルにシナリオがなく、docs/ だけが根拠で、Design Feedback の product-model/ の行の承認までは暫定)

---

### User Story 3 - 全部取り直して消えた課題を片付ける (Priority: P2)

利用者が全部取り直すを選ぶと、全案件の課題を前回の内容を使わずに取り直し、元で消えた課題を外す。

**Why this priority**: 更新だけでは消えた課題が残るため必要だが、使う頻度は低い。

**Independent Test**: 元から1件消えた状態で全部取り直し、その課題が画面から消えることを確かめる。

**Acceptance Scenarios**:

1. **Given** 保存した課題のうち1件が元のサービスで消えている, **When** 全部取り直すを選ぶ, **Then** 全案件の課題が
   元と同じ並びになり、消えた課題は画面からも消える(`refetch-all-tasks/refetch-every-task`)
2. **Given** 1つの取得元の課題が、1回で取れる上限より多い, **When** 全部取り直すを選ぶ, **Then** 取れた分が新しくなり、
   まだ取れていない課題は前回の内容のまま残り、「まだあります」と伝わる。もう一度選ぶと止まったところから続け、
   最後まで取れたときだけ、元で消えた課題が外れる(`refetch-all-tasks/refetch-in-several-rounds`)
3. **Given** 全部取り直しの続きの途中である, **When** 更新を押す, **Then** 更新だけが行われ、続きの位置は残る。
   更新中にもう一度更新を押しても、2回目は受け付けない
   ([docs/全体構成.md](../../docs/全体構成.md#全部取り直す)。`refetch-all-tasks/refetch-in-several-rounds`、
   `refresh-project-tasks/refresh-changed-tasks`)

---

### User Story 4 - ガントチャートと一覧を切り替え、サービスを隠す (Priority: P2)

利用者は同じ課題をガントチャートか一覧で見て、見たくないサービスを隠す。

**Why this priority**: 期限の重なりと状態を見分ける補助で、取得の流れとは独立している。

**Independent Test**: 表示を切り替えても、サービスを隠しても、外部への通信がなく、保存した課題が減らないことを確かめる。

**Acceptance Scenarios**:

1. **Given** 課題の画面を開いている, **When** ガントチャートか一覧を選ぶ, **Then** 同じ課題が選んだ形で並び、
   外部へは取りに行かない(`switch-task-view/switch-between-gantt-and-list`)
2. **Given** 複数のサービスの課題が出ている, **When** サービスの印を外す, **Then** そのサービスの課題が画面から
   消え、他のサービスの課題だけが残り、保存した課題は消えない(`switch-task-view/hide-a-service`)

---

### User Story 5 - 課題を元のサービスで開く (Priority: P3)

利用者が課題の題名を選ぶと、元のサービスの課題のページがブラウザで開く。

**Why this priority**: 詳細の確認や書き換えは元のツールで続ける前提で、画面自体の価値には影響しない。

**Independent Test**: 課題の題名を選び、その課題の元のページがブラウザで開くことを確かめる。

**Acceptance Scenarios**:

1. **Given** 課題が出ている, **When** 題名を選ぶ, **Then** 元のサービスの課題のページがブラウザで開く
   (`open-original-task/open-a-task-in-its-service`)

---

### Edge Cases

- 課題の並び(期限がない課題と完了済みの課題の位置を含む)は、[並び順](../../docs/画面構成.md#課題の画面)に従い、この仕様では別の並びを決めない。始まる日がない課題は、ガントチャートで期限だけの印にする。
- 取得元ごとの失敗と取りきれなかったときの扱いは FR-005、FR-015、FR-016、FR-017 で決める。
- 設定の検査の通知には、案件名と項目の場所(キーの名前)だけを入れ、設定の値は入れない(FR-014)。
- 設定の形が違う案件(取得元が1つもない案件を含む)は、案件の一覧に出さず、どこが違うかを通知する
  ([docs/データ構造.md](../../docs/データ構造.md#設定settingsjson))。取得元が0の案件は選べないので、
  「課題がない」画面は出ない。
- 元のページの場所が `https://` で始まらない課題は、タスクにしないので画面に出ない
  ([docs/品質.md](../../docs/品質.md#プロパティベーステストで確かめる決まり))。
- 画面を開いたとき、時間がたったとき、表示を切り替えたときは、外部へ取りに行かない。
- サービスを隠した状態は保存せず、パネルを開くたびに全サービスを出す。
- 設定から消えた案件は一覧に出さず、次に控えを保存するときに、どの案件も使っていない取得元の保存した課題を消す。
- 全部取り直すは確認なしで始める。
- 同じ取得元を使う複数の案件は、取得元ごとの保存内容を共有する。一方の更新は他方の画面にも反映される(Clarifications Q5 で確定)。

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: 利用者は案件の一覧から案件を選び、その案件の Backlog、GitHub、GitLab の課題を、前回取った
  内容で、全サービスを混ぜて[並び順](../../docs/画面構成.md#課題の画面)で見られなければならない。最後に取った時刻も分かること。
  (`view-project-tasks/view-all-services-of-a-project`)
- **FR-002**: 利用者は案件の下のサービスを1つ選び、そのサービスの課題だけを見られなければならない。
  その画面で、サービスの印を付けると、他のサービスの課題を表示に足せること(取得元は足さない。FR-012)。
  (`view-project-tasks/view-one-service-of-a-project`)
- **FR-003**: まだ一度も更新していない案件を選んだとき、外部へ取りに行かず、課題がまだないことと更新を押す
  よう伝えなければならない。(`view-project-tasks/view-a-project-never-refreshed`)
- **FR-004**: 更新を押したとき、見せている範囲(案件、サービス、取得元のどれか)の取得元だけを、前回以降に
  変わった課題だけ取り、課題を置き換え、その取得元の最後に取った時刻を新しくしなければならない。範囲の外の
  取得元は取らず、変わらない。変わっていない課題は残すこと。画面に出す最後に取った時刻は、見せている範囲の
  取得元のうち最も古いものとする。ただし、ページの上限で取りきれなかった取得元の最後に取った時刻は新しくしない
  (FR-016、[research.md](research.md) R-03)。更新中と全部取り直し中は、更新も全部取り直しも受け付けない。
  実行中であることは、ステータスバーで分かること。
  ([docs/画面構成.md](../../docs/画面構成.md#課題の画面)、[docs/全体構成.md](../../docs/全体構成.md#全部取り直す)。
  `refresh-project-tasks/refresh-changed-tasks`)
- **FR-005**: 取得元が認証か通信で失敗したとき、その取得元の課題を前回の内容のまま残し、他の取得元は
  新しくし、失敗した取得元とトークンの期限切れかどうかを伝えなければならない。他の失敗の種類は FR-015 に従う。
  (`refresh-project-tasks/keep-tasks-when-a-service-fails`)
- **FR-006**: 全部取り直すを選んだとき、全案件の取得元から課題を前回の内容を使わずに取り、元のサービスで
  消えた課題を外さなければならない。(`refetch-all-tasks/refetch-every-task`)
- **FR-007**: 利用者は課題の画面で、ガントチャートと一覧を切り替えられなければならない。切り替えで、同じ課題を
  見せ、外部へ取りに行かないこと。(`switch-task-view/switch-between-gantt-and-list`)
- **FR-008**: 利用者はサービスの印を外して、そのサービスの課題を画面から隠せなければならない。保存した課題は
  消さないこと。(`switch-task-view/hide-a-service`)
- **FR-009**: 利用者が課題の題名を選んだとき、元のサービスの課題のページをブラウザで開かなければならない。
  画面から受け取るのは課題の id だけにし、ページの場所は拡張機能が保存した内容から引く。保存した内容にない id は
  無視する。ページの場所が `https://` で始まり、URL を解析した `hostname` を小文字にして、設定済みの取得元のホストと
  完全一致する場合だけ開く。ユーザー情報(`@`)付き、ポート違いの URL は開かない。文字列の前方一致では比べない。
  ([docs/セキュリティ.md](../../docs/セキュリティ.md#webview)。ホストの条件は Design Feedback の行で docs/ に挙げる。`open-original-task/open-a-task-in-its-service`)
- **FR-010**: 課題の内容が変わるのは、更新と全部取り直しのときだけでなければならない。画面を開いたとき、
  時間がたったとき、表示を切り替えたときは、外部へ取りに行かないこと。
  (業務ルール `tasks-change-only-on-refresh`。関わるシナリオ: `view-project-tasks/view-all-services-of-a-project`、
  `view-project-tasks/view-a-project-never-refreshed`、`switch-task-view/switch-between-gantt-and-list`、
  `switch-task-view/hide-a-service`、`refresh-project-tasks/refresh-changed-tasks`、`refetch-all-tasks/refetch-every-task`)
- **FR-011**: 外部のサービスへは、課題を取る操作だけを行わなければならない。課題の作成、更新、削除はしない。
  ([constitution II](../../.specify/memory/constitution.md)。[製品モデルの限定事項](../../product-model/product.md)
  「課題は見るだけで、作成、更新、削除はしない」。対象のシナリオ: 全11シナリオ。
  `view-project-tasks/view-all-services-of-a-project`、`view-project-tasks/view-one-service-of-a-project`、
  `view-project-tasks/view-one-connection-of-a-project`、`view-project-tasks/view-a-project-never-refreshed`、
  `refresh-project-tasks/refresh-changed-tasks`、`refresh-project-tasks/keep-tasks-when-a-service-fails`、
  `refetch-all-tasks/refetch-every-task`、`refetch-all-tasks/refetch-in-several-rounds`、
  `switch-task-view/switch-between-gantt-and-list`、`switch-task-view/hide-a-service`、
  `open-original-task/open-a-task-in-its-service`)
- **FR-012**: 案件と取得元は、利用者が設定に書いたものを使う。画面からは作らない。
  ([製品モデルの限定事項](../../product-model/product.md)「案件と取得元は、利用者がエディタの設定に書く」。
  前提とするシナリオ: `view-project-tasks/view-all-services-of-a-project`、
  `refresh-project-tasks/refresh-changed-tasks`)
- **FR-013**: 課題の題名や担当などの文字は、画面で文字として表示し、書式や命令として解釈させてはならない。
  ([constitution I](../../.specify/memory/constitution.md)。題名を出す
  `view-project-tasks/view-all-services-of-a-project`、`view-project-tasks/view-one-service-of-a-project`、
  `open-original-task/open-a-task-in-its-service`)
- **FR-014**: トークンと API キーは、画面、通知、ログ、保存した内容に出してはならない。失敗の通知、ログ、
  保存した内容には、接続先の URL(API キーを含む URL)と、通信の例外の文をそのまま入れないこと。設定の検査の通知は、案件名と項目の場所(キーの名前)だけで作り、
  設定の値は入れない。URL のクエリとユーザー情報は、通知やログの前に取り除く。
  ([constitution I](../../.specify/memory/constitution.md)。`refresh-project-tasks/keep-tasks-when-a-service-fails`)
- **FR-015**: 取得元の失敗は、種類ごとに、課題の扱いと伝える内容を決める。どの失敗でも、その取得元の課題は
  前回の内容のまま残す。環境変数がないときは、どの環境変数かを伝える。認証と権限は、トークンの期限切れか権限不足を
  伝える。404 は設定の間違いを伝える。429 は呼び出しの上限と、時間をおいて押すことを伝える。その他と通信の失敗は、
  取得に失敗したことを伝える。([docs/全体構成.md](../../docs/全体構成.md#エラーの扱い)。
  `refresh-project-tasks/keep-tasks-when-a-service-fails`)
- **FR-016**: 更新で、ページの上限に届いて取りきれなかった取得元は、取れた分だけを統合し、取りきれて
  いないことを伝えなければならない。(`refresh-project-tasks/refresh-changed-tasks`。
  [docs/全体構成.md](../../docs/全体構成.md#エラーの扱い)。製品モデルにこの振る舞いのシナリオはなく、根拠は docs/ だけである。Design Feedback の product-model/ の行が承認されるまでは暫定とする。)
- **FR-017**: 全部取り直しで、失敗した取得元と、ページの上限に届いて取りきれなかった取得元は、取れなかった
  ことを理由に、その取得元の課題を消してはならない。取りきれなかった取得元は、取れた分を入れ、残りは前回の
  内容のまま残し、もう一度押すよう伝える。次に全部取り直しを押したときは、止まったところから続け、最後まで
  取りきれたときだけ、元のサービスで消えた課題を外す。続きの途中で更新を押したときは、更新だけを行い、
  続きの位置は残す。
  (`refetch-all-tasks/refetch-every-task`、`refetch-all-tasks/refetch-in-several-rounds`。
  [docs/全体構成.md](../../docs/全体構成.md#全部取り直す)。製品モデルにこの振る舞いのシナリオはなく、根拠は docs/ だけである。Design Feedback の product-model/ の行が承認されるまでは暫定とする。)
- **FR-018**: 外部への通信は、設定した取得元の URL のホストだけに行う(複数のホストがありうる)。
  `https://` だけを受け付け、例外はホストが `127.0.0.1` か `localhost` の `http://`(自動の動作確認の偽の API)とする。
  別のホストへのリダイレクトと、同じホストでも `https://` 以外へのリダイレクトはたどらず、失敗として扱い、FR-015 の
  「その他の失敗」と同じく伝える。サーバーが返す次ページの URL も、取得元のホストで `https://` のときだけ使う。
  満たさないときは失敗として扱う。
  ([docs/セキュリティ.md](../../docs/セキュリティ.md#通信先)、[constitution I](../../.specify/memory/constitution.md)。
  `refresh-project-tasks/refresh-changed-tasks`、`refetch-all-tasks/refetch-every-task`)
- **FR-019**: 利用者は、サービスの下の取得元を1つ選び、その取得元の課題だけを同じ課題の画面で見られなければ
  ならない。取得元の行から開いたときは、サービスの印を出さず、「案件の全部を見る」で案件全体に戻せること。
  ([docs/画面構成.md](../../docs/画面構成.md#課題の画面)。`view-project-tasks/view-one-connection-of-a-project`)
- **FR-020**: `projects` と `credentials` は、ユーザーの設定だけから読み、ワークスペースの設定では変えられない
  ようにしなければならない。トークンは、`credentials` の `urlPrefix` に合う取得元にだけ送ること。
  ([docs/セキュリティ.md](../../docs/セキュリティ.md#通信先)。`refresh-project-tasks/refresh-changed-tasks`)
- **FR-021**: 拡張機能の起動時に、控えのファイルがない、壊れている、版が違うときは、空の控えから始めなければならない。
  案件は「まだ一度も更新していない」状態になり、FR-003 に従う。
  ([docs/全体構成.md](../../docs/全体構成.md)、[docs/データ構造.md](../../docs/データ構造.md#控えの型)。
  `view-project-tasks/view-a-project-never-refreshed`)
- **FR-022**: 利用者は、キーボードだけで、案件の選択、更新、表示の切り替え、サービスの印、題名を開く操作ができなければ
  ならない。([docs/画面構成.md](../../docs/画面構成.md#課題の画面)。製品モデルにこの振る舞いのシナリオはなく、
  根拠は docs/ だけである。Design Feedback の docs/ の行(キーボード)と product-model/ の行(キーボードのシナリオ。承認待ち)がマージされるまでは暫定とし、引くシナリオ id は未確定である。)

- **FR-023**: 取得元が0件の案件は、案件の選択に出さず、TreeView にも出さない。設定の検査で、取得元がないことを
  案件名だけで通知する(FR-014)。([docs/データ構造.md](../../docs/データ構造.md#設定settingsjson)。
  製品モデルにこの振る舞いのシナリオはなく、Design Feedback の product-model/ の行(取得元0件)が承認されるまでは暫定とする。
  近い既存シナリオ: `view-project-tasks/view-a-project-never-refreshed`)

### Key Entities

- **案件**: 利用者が見張る仕事のまとまり。名前、取得元、最後に取った時刻を持つ。
- **タスク**: 3サービスの課題を共通の形にそろえた写し。題名、状態、担当、始まる日、期限、サービス、
  元のページを持つ。
- **利用者**: 複数の案件をかけもちする一人の人。案件と取得元を自分で決める。

詳細は [product-model/entities/](../../product-model/entities/project.md) を参照する。

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 性能の数値の閾値は MVP では置かない。理由と扱いは [plan.md](plan.md) の Performance Goals と
  [research.md](research.md) R-07 にある(番号は他の SC の参照を保つため残す)。
- **SC-002**: 案件の選択、表示の切り替え、サービスの絞り込みの間に、外部サービスへの通信は0回である。
- **SC-003**: 3つの取得元のうち1つが失敗した更新で、残る2つの課題は新しくなり、失敗した1つの課題は
  前回の件数のまま残る。
- **SC-004**: 全部取り直しのあと、取りきれた取得元で元のサービスで消えた課題が画面に残る件数は0件である。
  取りきれなかった取得元の生きている課題は、取れなかったことを理由に消えない(FR-017)。
- **SC-005**: 製品モデルの11のシナリオのすべてに、対応する自動の動作確認が1つずつある。
- **SC-006**: 失敗の通知、ログ、保存した内容を全件調べて、トークンの値、API キーを含む URL、通信の例外の文を
  含むものが0件である。
- **SC-007**: 別のホストへのリダイレクト、同じホストで `http://` へのリダイレクト、別のホストの次ページの URL を返す
  偽の API で更新したとき、その先への通信が0回で、トークンが送られず、その取得元が失敗として伝わる。
- **SC-008**: 画面から控えにない id、または `https://` でない場所の課題の id を受けたとき、ブラウザで開く操作が0回である。
  ホストに `@` が付く URL、ポート違いの URL、大文字小文字だけ違うホストの扱い(後者は開く、前者2つは開かない)も確かめる。
- **SC-009**: ワークスペースの設定で取得元の URL を書き換えても、書き換えた先への通信が0回で、トークンが
  送られない。トークンは `urlPrefix` に合わない取得元には送られない(FR-020)。
- **SC-010**: 設定の検査の通知に、設定の値(URL のクエリ、ユーザー情報を含む)を含むものが0件である(FR-014)。

## Assumptions

- 一人で使う個人用の拡張機能で、公開せずファイルで入れる。複数人での共有やログインはない。
- 案件と取得元の設定、トークンの置き場所、取得の上限の数値などの作り方は
  [docs/](../../docs/README.md) に従い、plan で扱う。
- 製品モデルのシナリオにない振る舞い(取りきれなかったときの通知、呼び出しの上限、失敗の種類ごとの伝え方、
  期限のない課題の並び、全部取り直しで取りきれなかった取得元の扱い)は、すでに docs/ が決めているので、FR から
  docs/ のリンクで指す。FR-017 は [docs/全体構成.md](../../docs/全体構成.md#全部取り直す) に従う。
- 自動の定期更新、課題の書き戻し、複数人向けの認証は対象外とする。

## Design Feedback

| 変える先 | 節 | 中身 | 設計の PR | 状態 |
| --- | --- | --- | --- | --- |
| docs/ | セキュリティ.md「Webview」のリンク | 開く条件に、URL を解析した `hostname` を小文字で取得元のホストと完全一致させ、ユーザー情報付きとポート違いを拒否することを足す | #7 | PR open |
| docs/ | セキュリティ.md「通信先」 | 次ページの URL も取得元のホストで `https://` のときだけ使うこと、同じホストでも `https://` 以外へのリダイレクトは失敗にすることを足す | #7 | PR open |
| docs/ | 画面構成.md「課題の画面」、データ構造.md の `fetchedAt` | 画面の「最終更新」は、見せている範囲の取得元の `fetchedAt` のうち最も古いものと決める | #7 | PR open |
| docs/ | セキュリティ.md「通信先」(または品質.md) | 設定の検査の通知は、案件名とキーの名前だけで作り、設定の値、URL のクエリ、ユーザー情報を入れない | #7 | PR open |
| docs/ | 画面構成.md「課題の画面」 | キーボードだけで、案件の選択、更新、表示の切り替え、サービスの印、題名を開く操作ができることを足す(今は定めがない) | (なし) | proposed |
| product-model/ | capabilities/refresh-project-tasks | 取りきれなかった更新と 429 のシナリオがない(FR-015、FR-016)。`/pdd-ideate` で案を作り、承認後に設計の PR にする | (未作成) | proposed |
| product-model/ | capabilities/refetch-all-tasks | 全部取り直しの一部失敗・取りきれなかったときのシナリオがない(FR-017) | (未作成) | proposed |
| product-model/ | capabilities/view-project-tasks | 取得元0件の案件のシナリオがない(FR-023) | (未作成) | proposed |
| product-model/ | capabilities/view-project-tasks(または新しい Capability) | キーボード操作のシナリオがない(FR-022) | (未作成) | proposed |
