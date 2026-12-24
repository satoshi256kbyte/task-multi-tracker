# Feature Specification: サービス・種類のアイコンと PR/MR の状態の札(pr-status-icons)

**Feature Branch**: `005-pr-status-icons`

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description: "課題・PR・MR の元のサービスと種類をアイコンで出し、開いている PR と MR に、下書き、
承認(承認済み・要修正・未承認)、CI(成功・失敗・実行中)、競合の札を小さく目立つ形で付ける。
状態を読めなかったものは「不明」の札を1つ付ける。一覧では、札で絞り込み、札の順に並べ替えられる。"

製品が何をするかは [product-model/](../../product-model/product.md) が正である。作り方は
[docs/](../../docs/README.md) に従い、この文書には書かない。対象のシナリオは次の3つ。

- [see-pull-request-states-at-a-glance](../../product-model/capabilities/switch-task-view/scenarios/see-pull-request-states-at-a-glance.md)
- [refresh-pull-request-states](../../product-model/capabilities/refresh-project-tasks/scenarios/refresh-pull-request-states.md)
- [filter-and-sort-by-pull-request-states](../../product-model/capabilities/switch-task-view/scenarios/filter-and-sort-by-pull-request-states.md)

決まりは [docs/画面構成.md](../../docs/画面構成.md#課題の画面)、[docs/外部API.md](../../docs/外部API.md)、
[docs/データ構造.md](../../docs/データ構造.md)、[docs/全体構成.md](../../docs/全体構成.md)、
[docs/セキュリティ.md](../../docs/セキュリティ.md) にある。

## Clarifications

### Session 2026-12-24

- Q: 競合をサービスがまだ計算中(値が決まっていない)のとき、札はどうするか? → A: 「競合」の札は出さない。
  次の更新で読み直す(利用者が確定)
- Q: 承認の札は、下書きの PR/MR にも出すか? → A: 出す。下書きと承認は別の札として並べる(利用者が確定)
- Q: 状態を読めなかった PR/MR は、札をどうするか? → A: 「不明」の札を1つ出す。前回の札は残さない。
  一度も読めていないものも同じ。下書きの札は出す(利用者が確定。設計は #34)
- Q: 枝の行は、この機能でどこまで作るか? → A: 枝の行は 004-pr-branches で作った(main に取り込み済み)。この機能は、
  枝の行に札を付け、一覧とほかの行にアイコンを足す範囲にとどめる(利用者の指示。枝の行のアイコンは 004 で入っている)
- Q: 札を押したり、札で絞り込んだりできるか? → A: 一覧で、札で絞り込み(選んだ札のどれかを持つもの)と、
  札の順の並び替えができる。札そのものは押せず、上の帯で選ぶ(利用者が確定。設計は #34、
  シナリオ `switch-task-view/filter-and-sort-by-pull-request-states`)
- Q: 状態の取得だけが失敗したとき、最終更新は? → A: 進める。その取得元のエラー行を1行出す(利用者が確定)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - 元のサービスと種類をアイコンで見分ける (Priority: P1)

利用者は課題の画面で、一覧かガントチャートを見る。どのタスクも、題名の左に、元のサービス(Backlog、GitHub、GitLab)と
種類(課題、プルリクエスト、マージリクエスト)の2つの小さなアイコンが並ぶ。アイコンに重ねると、
「GitHub のプルリクエスト」のように名前が出る。

**Why this priority**: 3つのサービスと3つの種類が混ざる画面で、文字を読まずに見分けられることが、この機能の土台である。

**Independent Test**: 3サービスの課題、GitHub のプルリクエスト、GitLab のマージリクエストを用意し、一覧とガントを開いて、
アイコンと名前の表示を確かめる。外部への通信がないことも確かめる。

**Acceptance Scenarios**:

1. **Given** 3サービスの課題、プルリクエスト、マージリクエストがある, **When** 一覧を選ぶ, **Then** どの行にも、
   サービスと種類の2つのアイコンが題名の左に出る(`switch-task-view/see-pull-request-states-at-a-glance`)
2. **Given** 一覧にアイコンが出ている, **When** アイコンに重ねる, **Then** 「GitHub のプルリクエスト」のように、
   サービスと種類の名前が出る。読み上げにも同じ名前が渡る(`switch-task-view/see-pull-request-states-at-a-glance`)
3. **Given** 課題だけがある案件, **When** ガントチャートを選ぶ, **Then** 左の名前の列にも、同じアイコンが出る
   (`switch-task-view/see-pull-request-states-at-a-glance`)
4. **Given** 明るいテーマと暗いテーマ, **When** 画面を見る, **Then** どちらでも、アイコンが見える
   (`switch-task-view/see-pull-request-states-at-a-glance`)

---

### User Story 2 - 開いている PR/MR の状態を札で見る (Priority: P1)

利用者は、開いているプルリクエストとマージリクエストの題名の右に、小さな札が並ぶのを見る。下書きなら「下書き」、
承認は「承認済み」「要修正」「未承認」、CI は「CI ✓」「CI ✗」「CI …」、競合していれば「競合」。
状態を読めなかったものは、承認、CI、競合の代わりに「不明」が1つ出る。行を開かずに、状態が分かる。

**Why this priority**: 期限が近い課題のプルリクエストから対応するための、この機能の目的である。

**Independent Test**: 下書き、承認済み、要修正、未承認、CI の3状態、CI なし、競合ありのプルリクエストとマージリクエスト、
さらにマージ済みと閉じたもの、状態を読めなかったものを用意し、一覧で札の有無と文字を確かめる。

**Acceptance Scenarios**:

1. **Given** 下書きの PR がある, **When** 一覧を選ぶ, **Then** 「下書き」の札が出る
   (`switch-task-view/see-pull-request-states-at-a-glance`)
2. **Given** 承認済み、要修正、未承認の PR/MR がある, **When** 一覧を選ぶ, **Then** それぞれ「承認済み」「要修正」「未承認」が出る
   (`switch-task-view/see-pull-request-states-at-a-glance`)
3. **Given** CI が成功、失敗、実行中の PR/MR がある, **When** 一覧を選ぶ, **Then** それぞれ「CI ✓」「CI ✗」「CI …」が出る。
   CI がないものには CI の札が出ない(`switch-task-view/see-pull-request-states-at-a-glance`)
4. **Given** 競合している PR/MR がある, **When** 一覧を選ぶ, **Then** 「競合」の札が出る。競合していないものと、
   サービスがまだ計算中のものには出ない(`switch-task-view/see-pull-request-states-at-a-glance`)
5. **Given** マージ済みと閉じたものがある, **When** 一覧を選ぶ, **Then** 承認、CI、競合の札は出ない
   (`switch-task-view/see-pull-request-states-at-a-glance`)
6. **Given** 札が出ている, **When** 色が見えない状態で見る, **Then** 札の文字だけで状態が分かる。問題のある札(要修正、
   CI ✗、競合)は、ほかより強い色で出る。「不明」は灰色の点線の枠だけで出る。塗りの札の文字と塗りの色の差は、コントラスト比 4.5:1 以上である
   (`switch-task-view/see-pull-request-states-at-a-glance`)
7. **Given** 状態を読めなかった PR/MR がある(一度も読めていないものも含む), **When** 一覧を選ぶ,
   **Then** 承認、CI、競合の札の代わりに「不明」の札が1つ出る。前回の札は残らない。下書きなら、下書きの札も出る
   (`switch-task-view/see-pull-request-states-at-a-glance`)

---

### User Story 3 - 更新のたびに状態を読み直す (Priority: P1)

前回の更新のあとで、プルリクエストが承認されるか CI が終わったとき、利用者が更新を押すと、札が今の状態になる。
プルリクエストそのものの更新の時刻が変わっていなくても、読み直される。全部取り直しでも同じである。

**Why this priority**: CI の結果などは更新の時刻を変えないため、読み直さないと札が古いまま残り、誤った状態を見せる。

**Independent Test**: 更新の時刻を変えずに CI と承認の状態だけを変えた返事を用意し、更新後に札が変わることを確かめる。
状態の取得だけを失敗させ、札が「不明」になることと、課題の取得の成功(最終更新が進むこと)が残ることも確かめる。

**Acceptance Scenarios**:

1. **Given** 前回から CI が終わり、プルリクエストの更新の時刻は同じ, **When** 更新を押す, **Then** CI の札が今の状態になる
   (`refresh-project-tasks/refresh-pull-request-states`)
2. **Given** 前回から承認された, **When** 更新を押す, **Then** 承認の札が「承認済み」になる
   (`refresh-project-tasks/refresh-pull-request-states`)
3. **Given** 全部取り直しを実行する, **When** 取り終える, **Then** 開いている PR/MR の状態も読み直される
   (`refresh-project-tasks/refresh-pull-request-states`)
4. **Given** 状態の取得だけが失敗した, **When** 更新を押す, **Then** 課題と PR/MR の取得は成功のまま残り、その取得元の
   最終更新は進む。読めなかった開いている PR/MR は、前回の札を残さず「不明」の札になる(下書きの札は出る)。
   課題の一覧は更新され、その取得元のエラー行が1行出る(`refresh-project-tasks/refresh-pull-request-states`、
   `switch-task-view/see-pull-request-states-at-a-glance`)
5. **Given** 開いている PR/MR が、マージされるか閉じられた, **When** 更新を押す, **Then** 承認、CI、競合の札は消える
   (`refresh-project-tasks/refresh-pull-request-states`)
6. **Given** 版が古い控えがある, **When** 拡張機能を開く, **Then** その控えは使わず、空から始め、「まだ一度も更新していない」
   状態になる。利用者が更新を押すと、全部を取り直す(差分の取得ではない)
   (`refresh-project-tasks/refresh-pull-request-states`、`view-a-project-never-refreshed`)

---

### User Story 4 - 札で絞り込み、札の順に並べる (Priority: P2)

利用者は、一覧の上の帯で、札の種類(下書き、承認済み、要修正、未承認、不明、CI ✓、CI ✗、CI …、競合)をいくつでも選ぶ。
選んだ札のどれかを持つ PR/MR だけが並ぶ。札の種類の横に、今見えているものの数が出る。並びは「期限の順」(デフォルト)と
「札の順」から選ぶ。札の順では、競合、CI ✗、要修正など、困っているものが上に来る。

**Why this priority**: 状態が見えても、困っているものを探すのに全行を見る必要があるなら、対応の順を決めにくい。

**Independent Test**: 札の違う PR/MR、課題、マージ済み、閉じたものを用意し、札を選んで行の増減と数を確かめる。
並びを札の順にして行の順を確かめる。外部への通信がないことと、ガントで操作が出ないことも確かめる。

**Acceptance Scenarios**:

1. **Given** 札の違う PR/MR と課題がある, **When** 札の種類を1つ以上選ぶ, **Then** 選んだ札のどれか(OR)を持つ開いている
   PR/MR だけが並ぶ。課題と、マージ済みや閉じたものは隠れる。何も選ばなければ全部が並ぶ
   (`switch-task-view/filter-and-sort-by-pull-request-states`)
2. **Given** サービスの印で GitHub だけを選んでいる, **When** 札を選ぶ, **Then** 両方に当てはまるもの(AND)だけが並ぶ
   (`switch-task-view/filter-and-sort-by-pull-request-states`)
3. **Given** 一覧が見えている, **When** 札の種類の横を見る, **Then** 今見えているタスクのうち、その札を持つものの数が出る。
   0件の札も選べる(`switch-task-view/filter-and-sort-by-pull-request-states`)
4. **Given** 並びが「期限の順」である, **When** 「札の順」を選ぶ, **Then** 行が持つ札のうち一番上の札で並ぶ。上から、競合、
   CI ✗、要修正、不明、CI …、未承認、下書き、承認済み、CI ✓。札のないもの(課題、完了したもの)は最後。
   同じ順位の中は期限の順(`switch-task-view/filter-and-sort-by-pull-request-states`)
5. **Given** 絞り込みと並びを変えた, **When** 変える, **Then** 外部への通信はなく、手元の課題は変わらない。
   パネルを開き直すと、絞り込みなし、期限の順に戻る(`switch-task-view/filter-and-sort-by-pull-request-states`)
6. **Given** ガントチャートを見ている, **When** 上の帯を見る, **Then** 札の絞り込みと並びの選択は出ない
   (`switch-task-view/filter-and-sort-by-pull-request-states`)
7. **Given** 札が出ている, **When** 札を押す, **Then** 何も起きない。絞り込みは上の帯で選ぶ(`switch-task-view/filter-and-sort-by-pull-request-states`)

---

### User Story 5 - ガントの枝の行にも同じアイコンと札を付ける (Priority: P3)

ガントの枝の行(004-pr-branches で作り、main に入っている)にも、一覧と同じ札が付く。アイコンは枝の行にすでに出ている。

**Why this priority**: 枝の行そのものはこの機能の範囲外で、すでにある行に札を合わせる。

**Independent Test**: 枝の行がある状態で、ガントの枝の行に、一覧と同じアイコンと札が出ることを確かめる。

**Acceptance Scenarios**:

1. **Given** ガントに枝の行がある, **When** ガントチャートを選ぶ, **Then** 枝の行の題名の左にアイコン、右に札が出て、
   一覧と同じ文字と色になる(`switch-task-view/see-pull-request-states-at-a-glance`)

---

### Edge Cases

- 課題(`kind` が課題)には札を出さない。アイコンだけが付く。
- 開いている PR/MR で、CI がない(CI の値がない)ものには、CI の札を出さない。
- 競合の値が決まっていない(サービスが計算中)ものには、競合の札を出さない(Q1)。
- 状態を読めなかった PR/MR(通信の失敗、ページの上限、一度も読めていない)は、前回の札を残さず、承認、CI、競合の
  代わりに「不明」の札を1つ出す。下書きの札は出す。
- 状態のページの上限(取得元ごとに 20 ページ)で読めなかったものも、「不明」になる。
- 控えの `review` が決まった値以外のとき、その PR/MR は読めていないものとして「不明」で出し、控え全体は捨てない。
- 状態の取得だけが失敗しても、その取得元の最終更新は進み、エラー行が1行出る。
- 札で絞り込んだ結果が0件のときは、行が何も並ばない。札の数は0と出て、その札も選べる。
- 札の順で、札を2つ以上持つ行は、一番上の札で並ぶ。
- 札が多く、行の幅に収まらないときは、札を折り返し、切り捨てない。
- アイコンの画像が読み込めなくても、サービスと種類の名前は読み上げと重ねた表示に残る。
- 題名や取得元の名前に HTML や命令に見える文字があっても、文字として出す。
- この機能は、ガントに枝の行を新しく作らない。すでにある枝の行に、札を付けるだけである。

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: 一覧とガントの左の名前の列で、各タスクの題名の左に、元のサービス(Backlog、GitHub、GitLab)のアイコンと、
  種類(課題、プルリクエスト、マージリクエスト)のアイコンを出さなければならない。種類の文字の列は、
  アイコンに置き換える。Backlog は、ロゴではなく文字の「Backlog」で出す(設計 PR #38)。ガントの枝の行には、004 で出し済みである。([docs/画面構成.md](../../docs/画面構成.md#課題の画面)、`switch-task-view/see-pull-request-states-at-a-glance`)
- **FR-002**: アイコンには、サービスと種類の名前(「GitHub のプルリクエスト」など)を、重ねたときの表示と読み上げの名前の
  両方で付けなければならない。色や形だけに頼らない。アイコンと名前は、サービスと種類の決まった値の固定の表から選び、
  表にない値は「不明」のアイコンと名前にする。値をパスや文字列に使ってはならない。(`switch-task-view/see-pull-request-states-at-a-glance`)
- **FR-003**: アイコンは、拡張機能に同梱したものだけを使い、外から読み込んではならない。GitHub と GitLab のロゴの形と色は変えない。Backlog のロゴは使わない(設計 PR #38)。
  種類のアイコンの色はテーマの文字の色にし、明るいテーマと暗いテーマの両方で見えなければならない(アイコンと背景のコントラスト比は 3:1 以上)。
  (`switch-task-view/see-pull-request-states-at-a-glance`、[docs/セキュリティ.md](../../docs/セキュリティ.md#webview)、[constitution I](../../.specify/memory/constitution.md))
- **FR-004**: 開いている(完了していない)プルリクエストとマージリクエストの題名の右に、札を並べなければならない。
  並びは、下書き、承認、CI、競合の順で、出すものがない札は省く。一覧の行と、ガントの枝の行の両方に付ける。
  (`switch-task-view/see-pull-request-states-at-a-glance`)
- **FR-005**: 札は次の表のとおりに決める。承認の札は、状態が読めているときに必ず1つ出す。状態が読めていない開いたものには、承認の札の代わりに「不明」を出す。
  (`switch-task-view/see-pull-request-states-at-a-glance`)

  | 札 | 出すとき |
  | --- | --- |
  | 下書き | 状態が下書き |
  | 承認済み | 承認が承認済み |
  | 要修正 | 承認が要修正 |
  | 未承認 | 承認が未承認 |
  | CI ✓ | CI が成功 |
  | CI ✗ | CI が失敗 |
  | CI … | CI が実行中 |
  | 競合 | 競合が true |
  | 不明 | 状態を読めなかった(状態がない) |

- **FR-006**: CI がないもの、競合の値が決まっていない(サービスが計算中の)もの、競合していないものには、その札を出してはならない。
  状態を読めなかった(一度も読めていないものを含む)開いている PR/MR には、承認、CI、競合の札の代わりに「不明」の札を
  1つだけ出し、下書きなら下書きの札も出す。前回の札を残してはならない。(`switch-task-view/see-pull-request-states-at-a-glance`)
- **FR-007**: マージ済みと閉じたもの、課題には、承認、CI、競合の札を出してはならない。(`switch-task-view/see-pull-request-states-at-a-glance`)
- **FR-008**: 札は、文字を持たなければならない。色だけに頼らない。文字は本文より小さくし、角を丸めた帯にする。
  「不明」は灰色の点線の枠だけにする。問題のある札(要修正、CI ✗、競合)だけを強い色で塗り、塗りの札の文字と塗りの色のコントラスト比は、明るいテーマと
  暗いテーマの両方で 4.5:1 以上にする。
  札そのものは表示だけとし、押す操作は持たない。絞り込みは上の帯で選ぶ(Q5、FR-019)。
  ([docs/画面構成.md](../../docs/画面構成.md#課題の画面)、`switch-task-view/see-pull-request-states-at-a-glance`)
- **FR-009**: 更新と全部取り直しのたびに、課題とプルリクエストを取り終えたあと、開いているプルリクエストとマージリクエストの
  承認、CI、競合を、前回から変わったかにかかわらず、取得元ごとにまとめて読み直さなければならない。1つずつは呼ばない。GitHub の Projects の URL の取得元では、
  状態を `items` の取得と同時に読み、読み直しの呼び出しは増やさない。
  ([docs/外部API.md](../../docs/外部API.md#開いているプルリクエストとマージリクエストの状態承認ci競合)、
  `refresh-project-tasks/refresh-pull-request-states`)
- **FR-010**: 状態の読み方は、GitHub と GitLab で同じ結果になる決まり(docs/外部API.md の表)に従わなければならない。
  承認は、要修正が1つでもあれば要修正、なければ承認が1つでもあれば承認済み、どちらもなければ未承認とする。
  (`refresh-project-tasks/refresh-pull-request-states`)
- **FR-011**: 状態の読み取りは、取得元ごとに 20 ページまでとし、課題のページとは別に数えなければならない。上限に届いたら、
  そこまでを使い、読めなかったものは `review` を `null`(「不明」)にする。GitHub の Projects の URL の取得元は、状態を `items` の
  取得と同時に読むため、状態のページを別には数えず、`items` のページの上限(共通の決まり)に従う。(`refresh-project-tasks/refresh-pull-request-states`、
  [constitution III](../../.specify/memory/constitution.md))
- **FR-012**: 状態の取得が失敗したとき(通信の失敗、429 など)は、その取得元の状態の取得だけをやめ、課題と PR/MR の取得は
  成功のまま残さなければならない。読めなかった開いている PR/MR は、`review` を `null` にし、札は「不明」にする(前回の札は残さない)。
  その取得元の最終更新は課題の取得の成功で進め、状態の取得の失敗は、その取得元のエラー行(失敗した取得元ごとに1行)として出す。
  GraphQL は HTTP 200 でも本文の `errors` に失敗を入れるため、`errors` があれば失敗として扱い、読めなかったものは「不明」にする。
  エラーの文は `errors` の文面を使わず、サービス名、取得元、状態の種別だけで作る。(`refresh-project-tasks/refresh-pull-request-states`、
  `switch-task-view/see-pull-request-states-at-a-glance`、[constitution III](../../.specify/memory/constitution.md))
- **FR-013**: 状態の取得は、画面を開いたときや起動時には行わず、更新と全部取り直しのときだけ行わなければならない。
  状態は、控えから出す。(`refresh-project-tasks/refresh-pull-request-states`、[constitution III](../../.specify/memory/constitution.md))
- **FR-014**: 状態の取得は、読み取りだけにし、呼び先は課題の取得と同じホストだけ、トークンも同じものを使わなければならない。
  トークンやその一部を、画面、ログ、エラーメッセージ、控えに出してはならない。README に足す権限は、fine-grained token の読み取りだけにし、
  書き込みを含む権限(classic token の `repo` など)は案内しない。
  (`switch-task-view/see-pull-request-states-at-a-glance`、`refresh-project-tasks/refresh-pull-request-states`、
  [constitution I、II](../../.specify/memory/constitution.md)、[docs/セキュリティ.md](../../docs/セキュリティ.md))
- **FR-015**: 控えの版は 4 である(004 の取り込みで済み。この機能は版を上げない)。版が 4 でない控えは使わず、空から始め、案件は「まだ一度も更新していない」状態にする。
  各タスクは、状態(承認、CI、競合)か、状態がない(`null`)ことを持つ(`Task.review` は済み)。開いている PR/MR で `null` のものは「不明」で出す。
  課題と完了したものは、`null` で、札を出さない。決まった値以外の状態は、`null` として扱い、控え全体は捨てない。
  ([docs/データ構造.md](../../docs/データ構造.md#控えcachejson)、`refresh-project-tasks/refresh-pull-request-states`、
  `view-a-project-never-refreshed`)
  版が古い控えの利用者は、更新を押して全部を取り直す(docs/データ構造.md)。
- **FR-016**: 差分の取得で上書きするとき、既存のタスクの状態は前回の値を引き継ぎ、そのあとで読めたものだけを置き換えなければ
  ならない。完了したものと、読めなかった開いているものの状態は、なし(`null`)にする(古い状態を今の状態に見せないため)。(`refresh-project-tasks/refresh-pull-request-states`)
- **FR-017**: 外部から来る文字列(題名、取得元の名前など)と状態の値は、すべて文字として表示し、書式や命令として解釈させては
  ならない。札の文字は、決まった値からこちらで決めた文字だけを使う。
  アイコンと名前も同じで、知っている値の一覧にない値は「不明」と出す。
  (`switch-task-view/see-pull-request-states-at-a-glance`、`refresh-project-tasks/refresh-pull-request-states`、
  [constitution I](../../.specify/memory/constitution.md))
- **FR-018**: ガントの枝の行(004-pr-branches。main に入っている)に、同じアイコンと札を付けなければならない。アイコンは出し済みで、
  足すのは札である。この機能で、ガントに枝の行を足してはならない。(`switch-task-view/see-pull-request-states-at-a-glance`)
- **FR-019**: 一覧の上の帯に、札の種類(下書き、承認済み、要修正、未承認、不明、CI ✓、CI ✗、CI …、競合)を並べ、いくつでも
  選べなければならない。選んだ札のどれか(OR)を持つ開いている PR/MR だけを出し、課題とマージ済み、閉じたものは隠す。
  何も選ばなければ全部を出す。サービスの印と一緒に使ったときは、両方に当てはまるもの(AND)だけを出す。
  札の種類の横に、今見えているタスクのうち、その札を持つものの数を出し、0件の札も選べる。数えるのは、サービスの印で
  見えているタスクだけとし、札の選択では変わらない(1つ選んでも、ほかの札の数が0にならない)。
  札の絞り込みのボタンは、選んでいるかどうかを読み上げにも渡す。
  ([docs/画面構成.md](../../docs/画面構成.md#課題の画面)、`switch-task-view/filter-and-sort-by-pull-request-states`)
- **FR-020**: 一覧の並びに「期限の順」(デフォルト)と「札の順」の選択を出さなければならない。札の順は、行が持つ札のうち
  一番上の札で並べ、上から、競合、CI ✗、要修正、不明、CI …、未承認、下書き、承認済み、CI ✓とする。札のないもの
  (課題、完了したもの)は最後とし、同じ順位の中は期限の順にし、期限も同じときの順は `id` の昇順とする(docs への反映は plan の Design Feedback)。(`switch-task-view/filter-and-sort-by-pull-request-states`)
- **FR-021**: 絞り込みと並びは、Webview の中だけで行い、API を呼んではならない。状態は保存せず、パネルを開くたびに、
  絞り込みなし、期限の順に戻す。ガントを見ているときは、この2つの操作を出してはならない。(`switch-task-view/filter-and-sort-by-pull-request-states`)

### Key Entities

- **タスク**: サービス、種類、状態(下書き、開いている、マージ済み、閉じた)、完了、PR/MR の状態を使う。
- **PR/MR の状態**: 承認(承認済み、要修正、未承認)、CI(成功、失敗、実行中、なし)、競合(あり、なし、未定)。
  開いている PR/MR だけが持つ。読めなかったものは、状態がない(`null`)で、札は「不明」になる。
- **札**: PR/MR の状態を、文字と色で小さく示す印。保存しない。札の種類は、下書き、承認済み、要修正、未承認、不明、
  CI ✓、CI ✗、CI …、競合。

詳細は [product-model/entities/task.md](../../product-model/entities/task.md) を参照する。

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 一覧のすべての行で、サービスと種類のアイコンが、名前の表示つきで出る(100%)。
- **SC-002**: 開いている PR/MR のうち、状態を読めているものの 100% に、承認の札が1つ出る。マージ済みと閉じたもの、課題には、
  承認、CI、競合の札が0件である。状態を読めていない開いたものには、承認、CI、競合の札が0件で、「不明」の札が1つ出る。
- **SC-003**: 更新の時刻が同じで CI か承認だけが変わった PR/MR の 100% で、更新を1回押すと、札が今の状態になる。
- **SC-004**: 状態の取得だけが失敗したとき、課題の取得の成功が残り、
  その取得元の最終更新が進み、エラー行が1行出る。読めなかった開いているものの 100% が「不明」の札になり、
  前回の札が残るものは0件である。
- **SC-005**: 画面を開く、一覧とガントを切り替える、サービスの印を切り替える、札で絞る、並びを変えるときの外部サービスへの通信は0回である。
- **SC-006**: 1つの取得元で、更新1回に使う状態の読み取りは 20 ページまでである(Projects の URL の取得元は、`items` の取得に含めるため0ページ)。
- **SC-007**: 札で絞ったとき、選んだ札のどれかを持つ開いている PR/MR の 100% が並び、課題とマージ済み、閉じたものが0件である。
  札の順で、行の並びが決めた順位どおりである(100%)。
- **SC-008**: 製品モデルのシナリオ `see-pull-request-states-at-a-glance`、`refresh-pull-request-states`、
  `filter-and-sort-by-pull-request-states` の受け入れシナリオごとに、
  対応する自動の動作確認がある。自動では、札の有無、文字、アイコンの名前、絞り込みと並びの結果、色のコントラスト比の計算を確かめる。
  色の見え方と大きさは、手動で確かめる。枝の行の受け入れシナリオ(US5、FR-018)も、自動の動作確認の対象にする。

## Assumptions

- 対象は、001 の一覧とガントの名前の列、002 の PR/MR の取得、003 までの画面である。ガントの棒、期間、並び順、
  イナズマ線は変えない。
- ガントの枝の行は 004-pr-branches で作り、main に入っている。この機能は、その行に札を付ける(Q4)。
- 競合が計算中のものは、競合の札を出さず、次の更新で読み直す(Q1)。状態を読めなかったものは「不明」の札を1つ出す(Q3)。下書きでも承認の札を出す(Q2)。
- 札の並び、色、大きさの細かい値は、docs/画面構成.md に従い、plan で決める。
- GitHub のトークンの権限のうち、CI の状態を読むのに足りるものは、実装のときに確かめ、足りなければ README の権限の表に足す
  (docs/外部API.md の決め)。
- 設定、サービスの印の絞り込み、開く外部リンクの決まりは変えない。一覧の並びは、デフォルトの「期限の順」では変えず、
  「札の順」を選んだときだけ変わる。
