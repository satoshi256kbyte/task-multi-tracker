# Feature Specification: 課題の下の枝(pr-branches)

**Feature Branch**: `004-pr-branches`

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description: "pull-request-branches。ガントチャートの課題の下に、つながった完了していないプルリクエストと
マージリクエストを枝として出す。つながりは、題名、本文、コメントにある参照から決める。コメントは取得元ごとにまとめて読む。
product-model/capabilities/switch-task-view のシナリオ see-pull-requests-under-their-tasks と、refresh-project-tasks の
シナリオ read-comments-in-batches、docs/データ構造.md の「タスクのつながり」、docs/外部API.md の「本文とコメント」、
docs/画面構成.md の枝の決まりを実装する範囲を仕様にする。制度の上限を減らす施策は Issue #30 で、この機能の対象外。"

製品が何をするかは [product-model/](../../product-model/product.md) が正である。作り方は
[docs/](../../docs/README.md) に従い、この文書には書かない。対象のシナリオは
[see-pull-requests-under-their-tasks](../../product-model/capabilities/switch-task-view/scenarios/see-pull-requests-under-their-tasks.md)
と
[read-comments-in-batches](../../product-model/capabilities/refresh-project-tasks/scenarios/read-comments-in-batches.md)。
決まりは [docs/データ構造.md](../../docs/データ構造.md#タスクのつながり)、
[docs/外部API.md](../../docs/外部API.md#本文とコメントつながりを見つけるため)、
[docs/画面構成.md](../../docs/画面構成.md#課題の画面)、[docs/セキュリティ.md](../../docs/セキュリティ.md#本文とコメント)、
[docs/品質.md](../../docs/品質.md) にある。001、002 の実装への追加で、002 の「ガントは課題だけを出す」(FR-010)は、
この機能で「課題と、その下の枝」に変わる。

## Clarifications

### Session 2026-12-24

- Q: 枝にならないプルリクエストとマージリクエストの件数(n)は、サービスの印で隠したものを数えるか?
  → A: 数えない。見えているサービスの分だけ数える(`switch-task-view/hide-a-service` の案内の件数と同じ)。
  - Recommended: A / Options: A 見えている分だけ、B 全部
- Q: 同じ取得元の課題の更新だけを押したとき、コメントは読み直すか?
  → A: 更新のたびに、取得元ごとに続きから読む。全部取り直しの1回目だけ、最初から読み直す(docs/データ構造.md の決まり)。
  - Recommended: A / Options: A 続きから、B 毎回最初から
- Q: コメントの取得に失敗したとき、利用者に何を見せるか?
  → A: 失敗した取得元に1行、コメントを取りきれていないことと、もう一度更新を押すと続きから読むことを出す。
  課題は取れた分で新しくする。
  - Recommended: A / Options: A 取得元ごとに1行、B 画面全体で1行
- Q: 同じ課題の下に枝が2つ以上あるとき、枝どうしはどの順に並べるか?
  → A: プルリクエストとマージリクエストの `id` の昇順(同じ入力なら必ず同じ並び)。
  - Recommended: A / Options: A `id` の昇順、B 更新日時の新しい順、C 状態(開いている、下書き)の順

## User Scenarios & Testing *(mandatory)*

### User Story 1 - 課題の下に枝を見る (Priority: P1)

利用者は課題の画面でガントチャートを選ぶ。課題の行のすぐ下に、つながった完了していないプルリクエストとマージリクエストが、
字下げした枝の行で並ぶ。期限が近い課題の枝が上に来る。

**Why this priority**: 期限が近い課題のプルリクエストとマージリクエストから対応できることが、この機能の目的である。

**Independent Test**: 本文に課題の参照を書いたプルリクエストと、書いていないもの、完了したものを用意し、ガントを選んで、
枝の有無と並びを確かめる。コメントは使わず、題名と本文だけで試せる。

**Acceptance Scenarios**:

1. **Given** 本文に課題の URL を書いた、開いているプルリクエストがある, **When** ガントチャートを選ぶ,
   **Then** その課題の行のすぐ下に、左にサービスと種類のアイコンと題名の枝が出て、右に棒は出ない。状態の札は 005 が出す
   (`switch-task-view/see-pull-requests-under-their-tasks`)
2. **Given** 期限が違う2つの課題に、それぞれ枝がある, **When** ガントチャートを選ぶ, **Then** 期限が近い課題の枝が上に来る
   (`switch-task-view/see-pull-requests-under-their-tasks`)
3. **Given** 1つのマージリクエストが2つの課題につながる, **When** ガントチャートを選ぶ, **Then** 2つの課題の下に、
   それぞれ枝として出る(`switch-task-view/see-pull-requests-under-their-tasks`)
4. **Given** マージ済み、閉じた、どの課題にもつながらないプルリクエストとマージリクエストがある, **When** ガントチャートを選ぶ,
   **Then** それらは枝に出ず、一覧には出る(`switch-task-view/see-pull-requests-under-their-tasks`、`switch-task-view/list-pull-requests-only`)
5. **Given** 枝にならないプルリクエストとマージリクエストがある, **When** ガントチャートを選ぶ, **Then** ガントの上に
   「ほかの PR と MR は一覧に出ています(n件)」と出る(`switch-task-view/see-pull-requests-under-their-tasks`)
6. **Given** サービスの印で課題のサービスを外した, **When** 画面を見る, **Then** その課題の枝も隠れる。プルリクエストと
   マージリクエストのサービスの印を外したときも、その枝が隠れる(`switch-task-view/hide-a-service`)

---

### User Story 2 - コメントにしか書かれていないつながりも見る (Priority: P2)

利用者が更新を押すと、課題を取ったあと、取得元ごとにコメントをまとめて読み、つながりが新しくなる。コメントにしか参照がない
つながりの枝には、「コメントで言及」と文字が添えられる。

**Why this priority**: 題名と本文だけでは見つからないつながりを補う。US1 のあとで足せる。

**Independent Test**: 参照がコメントにだけあるプルリクエストを用意し、更新を押して、枝と「コメントで言及」を確かめる。
コメントの上限に届く場合と、取得に失敗する場合も試す。

**Acceptance Scenarios**:

1. **Given** 課題のコメントにだけ、プルリクエストの URL がある, **When** 更新を押す, **Then** 課題の下にその枝が出て、
   「コメントで言及」と添えられる(`switch-task-view/see-pull-requests-under-their-tasks`、`refresh-project-tasks/read-comments-in-batches`)
2. **Given** 本文とコメントの両方に参照がある, **When** 更新を押す, **Then** 枝に「コメントで言及」は添えられない
   (`switch-task-view/see-pull-requests-under-their-tasks`)
3. **Given** コメントを1回の取得で読める上限に届く, **When** 更新を押す, **Then** 読めたところまでのつながりを使い、
   課題は取れた分で新しくし、もう一度更新を押すと続きから読むことを伝える(`refresh-project-tasks/read-comments-in-batches`)
4. **Given** コメントの取得が失敗する(429、通信の失敗), **When** 更新を押す, **Then** 課題の取得は成功のまま残り、
   つながりは前回のまま、続きの位置は進まない(`refresh-project-tasks/read-comments-in-batches`)
5. **Given** 全部取り直しを始める, **When** 1回目のコメントの取得が成功する, **Then** その取得元のコメントは最初から読み直す。
   2回目以降は続きの位置から読んで足す。1回目が失敗したときは、前のつながりと続きの位置のままにする
   (`refresh-project-tasks/read-comments-in-batches`、`refetch-all-tasks/refetch-in-several-rounds`)
6. **Given** コメントを読み終えた, **When** 控えと画面を見る, **Then** コメントの文は、どこにも残らず、表示もされない
   (`refresh-project-tasks/read-comments-in-batches`)

---

### Edge Cases

- 自分自身への参照、同じ参照の重複は、1つにする。課題どうし、プルリクエストどうしの参照では、枝ができない。
- 参照が50件を超える文は、超える分を捨てる。文の先頭の10,000文字より後ろは読まない。
- `PROJ-123` 形式の Backlog の課題キーに当たる課題が、ホスト違いで2つ以上あるときは、つながない。
- 課題が1つもない案件では、枝は出ない。枝にならないプルリクエストとマージリクエストの案内だけが出る。
- 課題が隠れても、そのプルリクエストが別の見えている課題にもつながるなら、そちらの下には出る。
- GitHub の Projects の取得元は、コメントを取らない。題名と本文だけで見つける。
- 参照の URL は開かず、設定の取得元のホスト以外へは通信しない。本文とコメントの中の指示や HTML は、何もしない。
- 旧い版の控え(参照を持たないもの)は使わず、空から始める。利用者は全部取り直す。「控えを捨てた」という案内は出さない
  (docs/データ構造.md に案内の決まりがなく、更新を押せば取り直すだけで、失うものがないため。research R-09)。
- 一覧は、つながりにかかわらず、すべてのプルリクエストとマージリクエストを出す。
- 枝の行は、イナズマ線の点を持たない。線は枝の行の上をそのまま通る(003)。
- 枝の行は、005 の札の絞り込みと並び替え(一覧だけの機能)の影響を受けない。ガントでは、絞り込みも並び替えも使わない。

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: 取得するとき、課題とプルリクエスト、マージリクエストの題名と本文(GitLab のマージリクエストは、ブランチ名も)から、
  参照を取り出してタスクに持たせなければならない。参照にするのは、タスクのページの URL、同じ取得元の `#n` と `!n`、
  Backlog の課題キーの3つの書き方だけで、文の先頭の10,000文字までを読み、1タスクあたり50件までにする。
  (`switch-task-view/see-pull-requests-under-their-tasks`)
- **FR-002**: 参照は、自分自身を除き、重複を1つにしなければならない。どんな文字列でも、結果は、タスクの `id` の形か
  Backlog の課題キーの形だけにする。(`switch-task-view/see-pull-requests-under-their-tasks`)
- **FR-003**: 更新のたびに、課題を取り終えた取得元ごとに、コメントをまとめて読み、コメントにある参照を、そのタスクの
  コメントの参照に足さなければならない。課題ごとにコメントを呼んではならない。コメントの参照も1タスクあたり50件までとし、
  超える分は捨てる。残すのは、読んだ順で先の50件とし、何回に分けて読んでも同じ結果にする。
  (`refresh-project-tasks/read-comments-in-batches`)
- **FR-004**: コメントの取得は、取得元の種類ごとの決まりに従う。Backlog は課題へのコメントの活動、GitHub のリポジトリは
  課題とプルリクエストのコメント、GitLab は課題とマージリクエストのコメント(システムが作ったメモは読まない)をまとめて読む。
  GitHub の Projects の取得元では、コメントを取らない。(`refresh-project-tasks/read-comments-in-batches`)
- **FR-005**: コメントの読みは、取得元ごとに続きの位置を持ち、更新を押すたびに続きから読まなければならない。何回かに
  分けて読んだ結果は、1回で全部読んだ結果と同じにする。全部取り直しは、1回目で、その取得元のコメントの参照と続きの位置を
  空に戻して最初から読み、2回目以降と最終回は、続きの位置から読んで参照を足す。最終回で課題を外しても、残ったタスクの
  コメントの参照は消さない。1回目のコメントの取得が失敗したときは、空に戻さず、前のコメントの参照と続きの位置のままにする。
  途中で止まっても、コメントの参照が空のまま画面に出てはならない。
  (`refresh-project-tasks/read-comments-in-batches`、`refetch-all-tasks/refetch-in-several-rounds`、
  `refetch-all-tasks/keep-tasks-when-a-refetch-fails`)
- **FR-006**: コメントのページは、課題のページとは別に数え、取得元ごとに1回の取得で20ページまでにしなければならない。
  上限に届いたら、読めたところまでを使い、続きの位置をそこまでにして、もう一度更新を押すと続きから読むことを伝える。
  伝えるのは、上限に届いた取得元ごとに1行とし、文は docs/画面構成.md のとおり、取得元の名前を頭に付けた
  「{取得元の名前}: コメントを取りきれていません。もう一度更新を押すと、続きから読みます」とする(失敗のときと同じ文)。失敗ではないので、失敗の1行(FR-007)が出るエラーの欄には出さず、別の案内として出す。
  (`refresh-project-tasks/read-comments-in-batches`)
- **FR-007**: コメントの取得が失敗したとき(429、通信の失敗)は、その取得元のコメントの取得だけをやめ、課題の取得は成功のまま
  残し、続きの位置は進めてはならない。失敗した取得元に1行、FR-006 と同じ文(取得元の名前を頭に付ける)を出す。
  (`refresh-project-tasks/read-comments-in-batches`)
- **FR-008**: コメントの文は、参照を取り出したらすぐ捨てなければならない。控え、画面、ログ、エラーの文に入れず、
  参照の URL へはアクセスしない。通信先は、設定の取得元のホストだけのままにする。コメントの取得にも、課題の取得と同じ
  [docs/セキュリティ.md](../../docs/セキュリティ.md#通信先)の守りを当てる。リダイレクトはたどらず、次のページは同じホストの
  `https://` だけをたどり、トークンは `urlPrefix` に当てはまる取得元にだけ送る。(`refresh-project-tasks/read-comments-in-batches`)
- **FR-009**: 控えは、タスクに題名と本文の参照、コメントの参照を持ち、取得元ごとにコメントの続きの位置を持たなければならない。
  控えの版は 4(`docs/データ構造.md`。参照は版 3、`review` は版 4 で、この機能は版 4 の上に作る)にし、`Task` は `review` も持つ
  (この機能では常に `null`。値を入れるのは 005)。版が 4 でない控えと、外れた形の控えは使わず、空から始める。控えへ統合するとき、
  コメントの参照と `review` は前の値を引き継ぐ。
  (`refresh-project-tasks/read-comments-in-batches`、[docs/データ構造.md](../../docs/データ構造.md#控えcachejson))
- **FR-010**: 画面に出すとき、保存済みのタスクのうち、課題とプルリクエスト(マージリクエスト)の組だけを、一方の参照にもう一方の
  `id` があれば、つながったと見なさなければならない。Backlog の課題キーは、Backlog の課題の `id` が `/{課題キー}` で終わるものだけに当て、当たる課題が
  2つ以上のときはつながない。つながりは画面に出すときに作り、控えに入れない。
  (`switch-task-view/see-pull-requests-under-their-tasks`)
- **FR-011**: つながりの強さは、題名と本文にあれば「本文」、コメントにしかなければ「コメント」としなければならない。
  両方にあれば「本文」とする。(`switch-task-view/see-pull-requests-under-their-tasks`)
- **FR-012**: ガントチャートは、課題の行のすぐ下に、つながった完了していない(`closed` が false の)プルリクエストと
  マージリクエストを、字下げした枝の行で出さなければならない。左にサービスと種類のアイコン(2つ。種類は `git-pull-request`。アイコンの決まりは docs/画面構成.md のとおりで、この機能が部品を作る)と
  題名を出し、題名の右には札の置き場所の要素(`branch-badges`)を空のまま置く。札は 005 の
  `switch-task-view/see-pull-request-states-at-a-glance` が出すので、この機能では中身を入れない。
  右に棒は出さない。つながりの強さが「コメント」のものには、「コメントで言及」と文字を添える。
  この機能のアイコンの適用は枝の行だけ。ガントとリストの課題の行、リストの行へのアイコンの適用は 005 の範囲とし、この機能では変えない。
  (`switch-task-view/see-pull-requests-under-their-tasks`、`switch-task-view/see-pull-request-states-at-a-glance`)
- **FR-013**: 枝の並びは、課題の並びに従い、同じ課題の下の枝どうしは `id` の昇順にしなければならない。1つのプルリクエストが複数の課題につながるときは、つながった
  課題のすべての下に出す(枝の数は、つながった課題の数と同じ)。(`switch-task-view/see-pull-requests-under-their-tasks`)
- **FR-014**: サービスの印で課題を隠したら、その枝も隠さなければならない。プルリクエストやマージリクエストのサービスの印を
  外したときも、その枝を隠す。(`switch-task-view/hide-a-service`)
- **FR-015**: 枝にならないプルリクエストとマージリクエストの件数 n は、見えているサービスのプルリクエストとマージリクエストの
  うち、見えている課題の下に枝として出ないものを数える(つながらない、完了している、つながる課題がすべて隠れている)。n が1件以上
  あるときは、ガントの上に「ほかの PR と MR は一覧に出ています(n件)」と出さなければならない。一覧は、つながりにかかわらず
  すべてを出す。(`switch-task-view/see-pull-requests-under-their-tasks`、`switch-task-view/list-pull-requests-only`)
- **FR-016**: 枝の題名、状態、取得元の名前などの外から来る文字列は、文字として表示し、書式や命令として解釈させてはならない。
  題名を選んだときの元のページの開き方は、001、002 と同じ決まりに従う。(`switch-task-view/see-pull-requests-under-their-tasks`、
  [constitution I](../../.specify/memory/constitution.md))
- **FR-017**: つながりの作成と表示は、外部サービスの API を呼んではならない。取りに行くのは、更新と全部取り直しだけとする。
  (`switch-task-view/see-pull-requests-under-their-tasks`、[constitution III](../../.specify/memory/constitution.md))

### Key Entities

- **タスク**: 種類、状態、完了、題名に加えて、題名と本文の参照、コメントの参照を持つ。参照は、タスクの `id` の形か課題キーの形だけ。
- **つながり**: 課題とプルリクエストかマージリクエストの組と、つながりの強さ(本文、コメント)。保存しない。
- **コメントの続きの位置**: 取得元ごとに、コメントをどこまで読んだかを覚える値。

詳細は [product-model/entities/task.md](../../product-model/entities/task.md) を参照する。

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 課題につながった完了していないプルリクエストとマージリクエストの、100% が課題の行のすぐ下に枝として出る。
  完了したものと、つながらないものは、0件が枝に出る。枝は、字下げされた行で、左に種類のアイコン(`git-pull-request`)とサービスのアイコンがあり、
  棒の要素がなく、サービスのアイコンも左にあり、題名の右に空の札の置き場所(`branch-badges`)があることを確かめる(`switch-task-view/see-pull-request-states-at-a-glance`)。
- **SC-002**: どのプルリクエストとマージリクエストも、枝に出る数は、つながった課題の数と同じである。
- **SC-003**: 取得元の課題が増えても、コメントを読む呼び出しは、取得元ごとに1回の取得で20ページまでである。
- **SC-004**: コメントを何回かに分けて読んだ結果が、1回で全部読んだ結果と、100% 同じである。
- **SC-005**: コメントの文が、控え、画面、ログ、エラーの文に残る件数が0件である。
- **SC-006**: コメントの取得に失敗しても、課題が新しくなる件数の割合は 100% である。
- **SC-007**: コメントの取得で、別のホストへのリダイレクトと、同じホストの `https://` 以外の次のページをたどった件数が0件で、
  トークンを `urlPrefix` に当てはまらない取得元へ送った件数が0件である。
- **SC-008**: 製品モデルのシナリオ `switch-task-view/see-pull-requests-under-their-tasks` と
  `refresh-project-tasks/read-comments-in-batches` の受け入れシナリオごとに、対応する自動の動作確認がある。

## Assumptions

- 対象は、001 の画面、002 のプルリクエストとマージリクエストの取得、003 のイナズマ線への追加である。
  ガントの棒、期間、課題の並びは変えない。
- 参照の形、つなぎ方、コメントの取り方、上限は、docs/ の決まりのとおりにする。作り方は plan で決める。
- 「制度の上限を減らす施策」は Issue #30 で扱い、この機能の対象外とする。
- つながりは、本文やコメントを書いた人が決める申告である。他人の課題の URL や `#n`、課題キーを書けば、その課題の下に枝が出る。
  書いた人の確かめはしない。課題とプルリクエストの取得元が同じかどうかでも絞らない。
- 担当者の名寄せ、期限、遅れの計算は、枝の有無で変わらない。

## Design Feedback

| 変える先 | 節 | 中身 | 設計の PR | 状態 |
| --- | --- | --- | --- | --- |
| docs | データ構造.md「控え」の統合 | 全部取り直しの1回目のコメントの取得が失敗したときは、`commentsSince` と `commentRefs` を空に戻さず前の値のままにする、と足す(今は、1回目に必ず空へ戻すと読める。失敗で枝が消えるため) | #32 | merged |
| docs | 画面構成.md | コメントの上限に届いたときの案内を出す場所(取得元ごとの1行、エラーの欄とは別)と文言を決める | #32 | merged |
| docs | 画面構成.md「課題の画面」 | 同じ課題の下の枝どうしを `id` の昇順に並べる(Q4) | #32 | merged |
