# Feature Specification: Backlog の CSV の取得元(backlog-csv-source)

**Feature Branch**: `009-backlog-csv-source`

**Created**: 2026-12-25

**Status**: Draft

**Input**: User description: "Backlog の取得元を、利用者が書き出した課題の CSV(コメントあり)からも読めるようにする。通信しない、
トークン不要、ファイルの中身で丸ごと置き換える、fetchedAt はファイルの更新時刻、文字の形は UTF-8 で読めなければ Shift_JIS。
E2E と単体テストの CSV は、作り物の値だけで作る(実物の中身を写さない)。"

製品が何をするかは [docs/](../../docs/README.md) の製品の記述が正である。作り方は [docs/](../../docs/README.md) に従い、
この文書には書かない。対象のシナリオは次の2つ。

- [refresh-project-tasks/refresh-from-a-backlog-csv](../../docs/機能-案件の課題の更新.md)
- [refetch-all-tasks/refetch-every-task](../../docs/機能-課題の全部の取り直し.md)

決まりは次の節にある。

- [docs/データ構造.md](../../docs/データ構造.md#taskmultitrackerprojects)(`sources` の `csv`)
- [docs/外部API.md](../../docs/外部API.md#backlog-の-csv)(CSV の形、列の対応)
- [docs/全体構成.md](../../docs/全体構成.md#csv-の取得元)(CSV の取得元の流れ)
- [docs/セキュリティ.md](../../docs/セキュリティ.md#csv-のファイル)(CSV のファイルの守り)

設計は main にマージ済みの PR #53 である。

## Clarifications

### Session 2026-12-25

質問は、推奨の答えを採った(利用者への確認は、この実行では行っていない)。

- Q: `csv` を Backlog 以外の URL に書いたときは? / Recommended: 形の違いとして、その案件を出さず通知する
  / Options: A 形の違い(推奨)、B 黙って無視する → A: A(docs は「Backlog の URL のときだけ」とだけ書く。Design Feedback の DF-1)
- Q: CSV の `キー` のプロジェクトキーが設定の URL と違う行は? / Recommended: その行だけ使わず、飛ばした行の数に数える
  / Options: A 行だけ飛ばす(推奨)、B ファイル全体を拒む → A: A(docs の決めどおり)
- Q: データ行が0件(1行目だけ)のときと、データ行はあるが1行も使えないときは? / Recommended: 前者だけ0件で置き換え、後者は前回のまま残す
  / Options: A 区別する(推奨)、B どちらも0件で置き換える → A: A(別のプロジェクトの CSV を置いて、課題が全部消えるのを防ぐ。
  1行目の列が足りなければ形の違い。DF-2)
- Q: `csv` の取得元が Backlog かどうかは、何で決めるか? / Recommended: URL の形(`https://<スペース>/projects/<キー>`)だけで決める
  / Options: A URL の形だけ(推奨)、B デフォルトのホスト(`*.backlog.com`、`*.backlog.jp`)か `credentials` の行も要る
  → A(確定)。この文書は A で書き、DF-3 を足した。B なら FR-002 との整合を直す
- Q: ワークスペースの設定の `csv` に、絶対パスや `~/` を書いてよいか? / Recommended: 書いてよい(ワークスペースの外を読める)と
  docs/セキュリティ.md に明記する / Options: A 書いてよいと明記(推奨)、B ワークスペースの中だけにする
  → A(確定)。相対パスはワークスペースの中に収める(FR-013)。DF-5

## User Scenarios & Testing *(mandatory)*

### User Story 1 - CSV で更新する (Priority: P1)

利用者は、Backlog の課題の検索画面から課題の CSV(コメントあり)を書き出し、決めた場所に置く。設定の取得元に `csv` でそのファイルの
場所を書く。更新を押すと、Backlog の API キーなしで、その取得元の課題が CSV の中身になる。

**Why this priority**: API キーの権限を絞れない利用者が、キーを渡さずに使えるようにする、この機能の目的である。

**Independent Test**: 作り物の値だけの CSV を置き、`csv` を書いた取得元で更新を押す。偽の API が1回も呼ばれないことと、
課題が CSV の件数になることを確かめる。

**Acceptance Scenarios**:

1. **Given** `csv` を書いた Backlog の取得元と、CSV がある, **When** 更新を押す, **Then** Backlog へ通信せず、
   その取得元の課題が CSV の中身になる(`refresh-project-tasks/refresh-from-a-backlog-csv`)
2. **Given** 前回の取得に、CSV にない課題がある, **When** 更新を押す, **Then** その課題は外れる(`refresh-project-tasks/refresh-from-a-backlog-csv`)
3. **Given** `csv` を書いた取得元で、トークンの環境変数がない, **When** 更新を押す, **Then** 環境変数がないという通知は出ず、
   CSV から取れる(`refresh-project-tasks/refresh-from-a-backlog-csv`)
4. **Given** CSV を置き換えた, **When** 更新と全部取り直すのそれぞれを押す, **Then** どちらも、ファイルを読み直して
   中身で置き換える(`refresh-project-tasks/refresh-from-a-backlog-csv`、`refetch-all-tasks/refetch-every-task`)
5. **Given** CSV を読めた, **When** 取得元の最後に取った時刻を見る, **Then** ファイルの更新時刻になっている
   (`refresh-project-tasks/refresh-from-a-backlog-csv`)
6. **Given** CSV を読めた, **When** 呼び出しの数の行を見る, **Then** 「CSV を読みました(n 件)」が出て、ファイルの場所は出ない
   (`refresh-project-tasks/refresh-from-a-backlog-csv`)

---

### User Story 2 - 書き出した CSV の形をそのまま読む (Priority: P1)

利用者は、Backlog が書き出した Shift_JIS のファイルを、変換せずに置く。UTF-8 に直したファイルでも読める。

**Why this priority**: 利用者がファイルを直さずに使えることが、API キーを使わない価値の前提である。

**Independent Test**: 同じ中身を、UTF-8(BOM つき、なし)と Shift_JIS で作り、LF と CRLF のものも作る。どれも同じ課題になることを確かめる。

**Acceptance Scenarios**:

1. **Given** UTF-8 の CSV(先頭の BOM がある、ない), **When** 読む, **Then** 正しく読め、BOM は値に入らない(`refresh-project-tasks/refresh-from-a-backlog-csv`)
2. **Given** UTF-8 として正しく読めない CSV, **When** 読む, **Then** Shift_JIS として読む(`refresh-project-tasks/refresh-from-a-backlog-csv`)
3. **Given** 行の区切りが LF か CRLF, **When** 読む, **Then** どちらも同じに読める(`refresh-project-tasks/refresh-from-a-backlog-csv`)
4. **Given** 値の中の改行が、文字の `\n` で書かれている, **When** 読む, **Then** 改行に戻して読む(`refresh-project-tasks/refresh-from-a-backlog-csv`)
5. **Given** 列 `キー`、`件名`、`状態ID`、`状態`、`担当者`、`開始日`、`期限日`、`更新日` がある, **When** 読む,
   **Then** 課題の `id`、`title`、`status`、`closed`、`assignee`、`start`、`due`、`url`、`updatedAt` が
   [docs/外部API.md](../../docs/外部API.md#backlog-の-csv) の対応表のとおりになる。`状態ID` が 4 のとき完了になり、
   空の `担当者` は担当者なしになる(`refresh-project-tasks/refresh-from-a-backlog-csv`)
6. **Given** `コメント1`、`コメント2`…の列がある(課題ごとに数が違う), **When** 読む,
   **Then** `件名`、`詳細`、すべてのコメントから、タスクのつながりの参照を取り出す。コメントの文は控えに入れない
   (`refresh-project-tasks/refresh-from-a-backlog-csv`)

---

### User Story 3 - 読めないときは前回のまま残し、どれかが分かる (Priority: P1)

利用者が、ファイルを動かした、別の形のファイルを置いた、大きすぎるファイルを置いたとき、その取得元は前回のまま残り、
どの取得元かが通知で分かる。ほかの取得元は、いつもどおり更新される。

**Why this priority**: 取得に失敗してもタスクを失わない、既存の決め(`refresh-project-tasks/keep-tasks-when-a-service-fails`)を CSV でも守るため。

**Independent Test**: 場所にファイルがない、列が足りない、10 MB を超える、データ行が10,001件、データ行が0件、全行が別のプロジェクトのキー、名前付きパイプ、の各 CSV を置き、
前回の課題が残ることと、通知に取得元の名前があり、ファイルの中身と場所がないことを確かめる。

**Acceptance Scenarios**:

1. **Given** ファイルがない, **When** 更新を押す, **Then** その取得元は前回のまま残り、取得元の名前と「読めない」ことを1行で通知する
   (`refresh-project-tasks/refresh-from-a-backlog-csv`)
2. **Given** 1行目に必要な列が足りない, **When** 更新を押す, **Then** 前回のまま残り、取得元の名前と足りない列の種類だけを
   通知する(`refresh-project-tasks/refresh-from-a-backlog-csv`)
3. **Given** ファイルが 10 MB を超える、またはデータ行(1行目は含めない)が 10,000 件を超える, **When** 更新を押す,
   **Then** 読まず(または結果を使わず)、前回のまま残す。ちょうど 10,000 件は読める(`refresh-project-tasks/refresh-from-a-backlog-csv`)
4. **Given** FR-010 の条件に当たる行がある, **When** 更新を押す, **Then** その行を飛ばして残りを取り、飛ばした行の数だけを通知する。
   値は通知に出さない(`refresh-project-tasks/refresh-from-a-backlog-csv`)
5. **Given** `キー` が `{設定のプロジェクトキー}-数字` の形でない行(別のプロジェクトのキーを含む)がある, **When** 読む,
   **Then** その行は使わず、飛ばした行の数に数える(`refresh-project-tasks/refresh-from-a-backlog-csv`)
6. **Given** 同じ `キー` の行が2つある, **When** 読む, **Then** `更新日` が新しい方を使う。外れた古い方は、飛ばした行の数に
   数えず、通知も出ない(`refresh-project-tasks/refresh-from-a-backlog-csv`)
7. **Given** データ行が0件(1行目の列は正しい), **When** 更新を押す, **Then** その取得元の課題を0件で置き換える
   (`refresh-project-tasks/refresh-from-a-backlog-csv`)
8. **Given** データ行はあるが、すべて飛ばす行になる(別のプロジェクトの CSV など), **When** 更新を押す,
   **Then** 形の違いとして前回のまま残し、取得元の名前と通知を出す。0件では置き換えない(`refresh-project-tasks/refresh-from-a-backlog-csv`)
9. **Given** ファイルが通常のファイルでない(名前付きパイプ、デバイス、シンボリックリンク、フォルダー), **When** 更新を押す,
   **Then** 読まず、前回のまま残す(`refresh-project-tasks/refresh-from-a-backlog-csv`)
10. **Given** 読んでいる間にファイルが 10 MB を超えて大きくなった, **When** 更新を押す, **Then** 10 MB で読むのをやめ、
    前回のまま残す(`refresh-project-tasks/refresh-from-a-backlog-csv`)
11. **Given** 1つの案件に、`csv` の取得元と API の取得元がある, **When** CSV の取得元だけが失敗する,
    **Then** API の取得元は取れ、CSV の取得元だけが前回のまま残る(`refresh-project-tasks/refresh-from-a-backlog-csv`)

---

### User Story 4 - CSV の場所を安全に決める (Priority: P2)

利用者は、`csv` に絶対パスか `~/` で始まるパスを書く。ワークスペースの設定では、ワークスペースのフォルダーからの相対パスも書く。

**Why this priority**: 設定に書いた1つのファイルだけを読み、ほかのファイルを読まないための守りである。

**Independent Test**: 末尾が `.csv` でない場所、フォルダー、`.CSV` の大文字、`~/` のパス、相対パスを `csv` に書いて確かめる。

**Acceptance Scenarios**:

1. **Given** `csv` の末尾が `.csv` でない, **When** 設定を読む, **Then** 設定の形の違いとして、その案件を出さずに通知し、
   ファイルを読まない(FR-013 と同じ扱い。`refresh-project-tasks/refresh-from-a-backlog-csv`)
2. **Given** `csv` の末尾が `.CSV` である, **When** 設定を読む, **Then** 読める(`refresh-project-tasks/refresh-from-a-backlog-csv`)
3. **Given** `csv` が `~/` で始まる, **When** 読む, **Then** ホストのホームのフォルダーからの場所として読む
   (`refresh-project-tasks/refresh-from-a-backlog-csv`)
4. **Given** ワークスペースの設定の `csv` が相対パスである, **When** 読む, **Then** ワークスペースのフォルダーからの場所として読む
   (`refresh-project-tasks/refresh-from-a-backlog-csv`)
5. **Given** 制限モードで、ワークスペースの設定に `csv` を書いた取得元がある, **When** 開く,
   **Then** その案件は使われず、ファイルを読まない(`refresh-project-tasks/refresh-from-a-backlog-csv`)
6. **Given** `csv` を Backlog 以外の URL に書いた, **When** 設定を読む, **Then** 設定の形の違いとして、その案件を出さずに通知する
   (`refresh-project-tasks/refresh-from-a-backlog-csv`)
7. **Given** ワークスペースの設定の `csv` が、`../` などで解決後にワークスペースのフォルダーの外になる相対パスである, **When** 設定を読む,
   **Then** 設定の形の違いとして、その案件を出さずに通知し、ファイルを読まない(`refresh-project-tasks/refresh-from-a-backlog-csv`)
8. **Given** ユーザー設定の `csv` が相対パスである, **When** 設定を読む, **Then** 設定の形の違いとして、その案件を出さずに通知する
   (`refresh-project-tasks/refresh-from-a-backlog-csv`)

---

### Edge Cases

- ファイルは読むだけで、書かない、動かさない、消さない。フォルダーはたどらない。通常のファイルだけを読む(FR-013)。
- 通知には、ファイルの中身と場所を入れない。取得元の名前と、何が違うか(列が足りない、など)だけを出す。
- CSV の値(件名、担当者名、コメント)は、画面に `textContent` で出す。HTML として解釈させない。
- コメントは1課題200件まで。それを超える列は読まない。
- 0バイトのファイル、または BOM だけのファイルは、1行目の列がないので、形の違い(FR-006)として前回のまま残す。
- どちらの文字の形でも意味のある文字にならないファイルは、必要な列が見つからないので、形の違い(FR-006)として前回のまま残す。
- CSV にない列(`詳細` がないなど)は、必要な列でなければ空として扱う。必要な列は、`キー`、`件名`、`状態ID`、`状態`、`担当者`、
  `開始日`、`期限日`、`更新日`。
- `更新日` は時差の印がないので、PC の時差の時刻として読み、並べ替えと統合の向きにだけ使う。画面には出さない。
- 空の CSV(データ行が0件)は、その取得元の課題を0件にする。データ行はあるのに1行も使えないときは、0件にせず前回のまま残す(FR-011)。
- 行を数えるときは、1行目(列の名前)を含めず、CSV のデータの1件(レコード)を1行と数える。引用符の中の本物の改行は、1件の中に数える。
- API と CSV を切り替えても、同じ取得元のキーで同じ控えを使う。切り替えた最初の更新は、丸ごと置き換わる。
- `csv` のある取得元では、PR と MR の状態の取得も、コメントのまとめ読みも行わない。
- 更新の途中でファイルが書き換わっても、1回の更新では読んだ時点の中身で完了させる。

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: `csv` を書いた Backlog の取得元は、更新と全部取り直すのどちらでも、Backlog へ通信せず、そのファイルを読み直さなければならない。
  ([docs/全体構成.md](../../docs/全体構成.md#csv-の取得元)、`refresh-project-tasks/refresh-from-a-backlog-csv`、`refetch-all-tasks/refetch-every-task`)
- **FR-002**: `csv` を書いた取得元には、トークンも `credentials` も環境変数も使ってはならない。環境変数がなくても、
  環境変数がないという通知を出してはならない。([docs/データ構造.md](../../docs/データ構造.md#taskmultitrackerprojects)、
  [constitution I](../../.specify/memory/constitution.md)、`refresh-project-tasks/refresh-from-a-backlog-csv`)
- **FR-003**: ファイルの中身で、その取得元の課題を丸ごと置き換え、CSV にない課題は外さなければならない。差分も続きの位置も持たない。
  全部取り直すの取得元の結果([docs/全体構成.md](../../docs/全体構成.md#csv-の取得元))では、読めたときは「最後まで取れた」(取れた課題だけで
  置き換わる)、読めないときは「前回のまま」に当たる。続きの位置を持たず、複数回に分ける取り直し(`refetch-in-several-rounds`)の
  対象にならない。(`refresh-project-tasks/refresh-from-a-backlog-csv`、`refetch-all-tasks/refetch-every-task`)
- **FR-004**: 読めたときの取得元の最後に取った時刻(`fetchedAt`)は、ファイルの更新時刻にしなければならない。読めないときは進めない。
  (`refresh-project-tasks/refresh-from-a-backlog-csv`)
- **FR-005**: 文字は、まず UTF-8(先頭の BOM は外す)で読み、正しく読めなければ Shift_JIS(cp932)で読まなければならない。
  行の区切りは LF と CRLF のどちらも受け付け、値の中の文字の `\n` は改行に戻さなければならない。
  ([docs/外部API.md](../../docs/外部API.md#backlog-の-csv)、`refresh-project-tasks/refresh-from-a-backlog-csv`)
- **FR-006**: 1行目の列の名前を調べ、必要な列(`キー`、`件名`、`状態ID`、`状態`、`担当者`、`開始日`、`期限日`、`更新日`)が
  足りないときは、ファイルの形の違いとして扱い、その取得元を前回のまま残さなければならない。(`refresh-project-tasks/refresh-from-a-backlog-csv`)
- **FR-007**: 各行を、docs の対応表のとおりに課題へ変えなければならない。`id` は `backlog:{ホスト}/{キー}`、`url` は
  `https://{ホスト}/view/{キー}`(ホストは設定の URL から)。`closed` は `状態ID` が 4 のとき。`start` と `due` は
  `YYYY/MM/DD` を `YYYY-MM-DD` にし、空のときは null にする。`キー` は `^{設定のプロジェクトキー}-[0-9]+$` に合う行だけ使う
  (`PROJ-1/../x`、`PROJ-1?a=b` のような値は使わない)。(`refresh-project-tasks/refresh-from-a-backlog-csv`)
- **FR-008**: `件名`、`詳細`、`コメント1`、`コメント2`…(1課題200件まで)から、タスクのつながりの参照を取り出さなければならない。
  取り出す入力は文頭 10,000 文字までとし、参照は1課題50件までとする
  ([docs/セキュリティ.md](../../docs/セキュリティ.md#本文とコメント))。この2つの制限は、テストの対象に入れる。文は、控え、画面、ログ、通知に入れない。([docs/セキュリティ.md](../../docs/セキュリティ.md#本文とコメント)、`refresh-project-tasks/refresh-from-a-backlog-csv`)
- **FR-009**: `キー` のプロジェクトキーが設定の URL のプロジェクトキーと違う行(FR-007 の形に合わない行)は使わず、
  同じ `キー` が2行あれば `更新日` が新しい方を使わなければならない。形が合わなくて使わなかった行は、飛ばした行の数に数える。
  重複で外れた古い方は読めた行なので、飛ばした行の数に数えない。(`refresh-project-tasks/refresh-from-a-backlog-csv`)
- **FR-010**: 次のどれかに当たる行は飛ばし、飛ばした行の数だけを通知しなければならない。値は通知に入れない。([docs/外部API.md](../../docs/外部API.md#backlog-の-csv))
  `キー` が空か FR-007 の形に合わない、`件名` が空、`状態ID` が整数でない、`更新日` が空か `YYYY/MM/DD HH:MM` の形でない、
  `開始日` か `期限日` が空でないのに `YYYY/MM/DD` の形でない。`開始日` と `期限日` が空の行は飛ばさず、null にする。
  空の `更新日` の行を飛ばすのは、`updatedAt` を空にできないため(docs/外部API.md、設計 PR #57)。(`refresh-project-tasks/refresh-from-a-backlog-csv`)
- **FR-011**: ファイルがない、読めない、通常のファイルでない、ファイルの形が違う、10 MB を超える、データ行が 10,000 件を超える、
  データ行はあるのに1行も使えない(別のプロジェクトの CSV など)ときは、読まず(または結果を使わず)、
  その取得元を前回のまま残し、取得元ごとに1行で通知しなければならない。ほかの取得元の取得は続ける。データ行が0件のときだけ、課題を0件で置き換える。
  ([docs/外部API.md](../../docs/外部API.md#backlog-の-csv)、[docs/セキュリティ.md](../../docs/セキュリティ.md#csv-のファイル))
  (`refresh-project-tasks/keep-tasks-when-a-service-fails`、`refresh-project-tasks/refresh-from-a-backlog-csv`)
- **FR-012**: 通知とログには、ファイルの中身と場所を入れず、取得元の名前と、何が違うか(列が足りない、など)だけを出さなければならない。
  ([docs/セキュリティ.md](../../docs/セキュリティ.md#csv-のファイル)、[constitution I](../../.specify/memory/constitution.md)、`refresh-project-tasks/refresh-from-a-backlog-csv`)
- **FR-013**: `csv` の場所は、絶対パスか `~/` で始まるパスとし、ワークスペースの設定ではワークスペースのフォルダーからの相対パスも
  使えなければならない。ワークスペースの相対パスは、解決後にワークスペースのフォルダーの中に収まらなければならない。
  ユーザー設定の相対パスは使えない。末尾が `.csv`(大文字小文字は問わない)でないもの、相対パスの決まりに反するものは、
  設定の形の違いとして、FR-015 と同じく案件を出さずに通知する。設定に書いた1つのファイルだけを読み、書かない、動かさない、
  消さない、フォルダーをたどらない。読む前にファイルの種類を調べ、通常のファイルだけを読む(名前付きパイプ、デバイス、フォルダー、
  シンボリックリンクは読まない)。読み込みは 10 MB で打ち切り、超えたら FR-011 のとおり前回のまま残す。(`refresh-project-tasks/refresh-from-a-backlog-csv`)
- **FR-014**: 制限モードでは、ワークスペースの設定の `csv` を使わず、そのファイルを読んではならない。
  ([docs/セキュリティ.md](../../docs/セキュリティ.md#csv-のファイル)、`refresh-project-tasks/refresh-from-a-backlog-csv`)
- **FR-015**: `csv` は Backlog の URL(`https://<スペース>/projects/<キー>` の形)の取得元だけに書けなければならない。
  Backlog かどうかは、この URL の形だけで決め、`credentials` もデフォルトのホスト一覧も要らない(FR-002 と整合。Q4、DF-3)。
  ほかのサービスの URL に書いたときは、設定の形の違いとして通知し、その案件は出さない(DF-1)。
  ファイルの中身の形の違い(FR-006)は、案件を出し、その取得元だけを前回のまま残す。(`refresh-project-tasks/refresh-from-a-backlog-csv`)
- **FR-016**: 呼び出しの数の行には、「CSV を読みました(n 件)」を出し、ファイルの場所は出さない。CSV の取得元では、PR と MR の状態の取得と、
  コメントのまとめ読みを行わない。(`refresh-project-tasks/refresh-from-a-backlog-csv`、[docs/全体構成.md](../../docs/全体構成.md#csv-の取得元))
- **FR-017**: CSV の値は、画面に `textContent` で出し、HTML として解釈させない。
  ([docs/セキュリティ.md](../../docs/セキュリティ.md#csv-のファイル)、`refresh-project-tasks/refresh-from-a-backlog-csv`)
- **FR-018**: E2E と単体テストで使う CSV は、作り物の値だけで作り、実物のファイルの中身(件名、人名、ホスト、キー)を写してはならない。
  (振る舞いの要件ではなく、テストの資産の決め。検証の対象は `refresh-project-tasks/refresh-from-a-backlog-csv` のシナリオで、
  [constitution I](../../.specify/memory/constitution.md) の秘密を持ち込まない方針による。`refresh-project-tasks/refresh-from-a-backlog-csv`)
- **FR-019**: README の「案件の設定」に、`csv` の書き方、API キーを渡さずに読めること、文字の形、ファイルの場所の決め、読めないときの
  動きを、利用者の言葉で書かなければならない。(`refresh-project-tasks/refresh-from-a-backlog-csv`)

### Key Entities

- **取得元**: 案件の1つの Backlog のプロジェクト。`csv` を持つと、API ではなくファイルから読む。
  [docs/製品のデータ.md](../../docs/製品のデータ.md#案件) を参照する。
- **タスク**: CSV の1行から作る課題。`id` は API の取得元と同じ形で、切り替えても同じ課題として扱う。
  [docs/製品のデータ.md](../../docs/製品のデータ.md#タスク) を参照する。
- **CSV のファイル**: 利用者が Backlog から書き出す。製品は読むだけで、書かない。値は控えに入れず、取り出した課題とつながりの参照だけを入れる。

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: `csv` を書いた取得元の更新で、Backlog への通信は0回で、トークンが使われることは0件である。
- **SC-002**: UTF-8(BOM つき、なし)と Shift_JIS、LF と CRLF の4通りの組み合わせの同じ中身の CSV が、すべて同じ課題になる。
- **SC-003**: ファイルがない、形が違う、大きすぎるときに、前回の課題が失われることは0件である。
- **SC-004**: 通知、ログ、控えに、CSV の中身(件名、人名、コメント)とファイルの場所が出ることは0件である。
- **SC-005**: US1〜US4 の受け入れシナリオのすべて(31件)に、自動の動作確認が1つ以上ある。
- **SC-006**: テストで使う CSV に、実物の中身が入っているものは0件である。

## Assumptions

- 対象は、001 の取得の流れと控え、006 の呼び出し数の行である。設定の画面は 008 の範囲で、ここでは変えない。
- 007 の設定の読み分け(ワークスペースの設定、制限モード)は main にあり、変えない。
- CSV の列の名前は、Backlog が書き出す日本語の名前のとおりとする。英語の画面で書き出した CSV は、この機能では対象にしない。
- `更新日` の時差は公式で確かめられていないため、PC の時差の時刻として読み、画面には出さない(docs の決め)。
- 読み方は、docs の「Backlog の CSV」の表を正とし、ここでは繰り返さない。
- [docs/製品のデータ.md](../../docs/製品のデータ.md#案件) の案件の `Last refreshed` は取得元の `fetchedAt`(FR-004、ファイルの更新時刻)を出す。CSV を書き出した時刻とは限らない。ファイルをコピーすると、時刻がずれることがある。意図した決めである。
- 絶対パスは、拡張機能を動かしている OS の絶対パスの決めに従う。

## Design Feedback

設計(`docs/`)に足りない点を、次の表にまとめた。設計の PR は #56。
plan の前に、すべての行に設計の PR 番号が入っていることを確かめる。

| ID | 変える先 | 節 | 中身 | 設計の PR | 状態 |
| --- | --- | --- | --- | --- | --- |
| DF-1 | docs/データ構造.md | `taskMultiTracker.projects` | `csv` を Backlog 以外の URL に書いたときは、形の違いとして通知し、その案件を出さないことを書く(今は「Backlog の URL のときだけ」とだけある) | #56 | merged |
| DF-2 | docs/外部API.md | Backlog の CSV | 課題0件で置き換えるのは、データ行が0件(1行目の列は正しい)のときだけと書く。データ行はあるのに1行も使えないときと、1行目の列が足りないときは、形の違いとして前回のまま残すと書く | #56 | merged |
| DF-3 | docs/データ構造.md | `taskMultiTracker.projects` | `csv` の取得元が Backlog かどうかは、URL の形(`https://<スペース>/projects/<キー>`)だけで決め、`credentials` もデフォルトのホスト一覧も要らないと書く(Q4 の回答しだい) | #56 | merged |
| DF-4 | docs/外部API.md | Backlog の CSV | 行を飛ばす条件(`キー` の形 `^<プロジェクトキー>-[0-9]+$`、`件名` が空、`状態ID` が整数でない、日付の形、空の日付は null)、重複で外れた行は飛ばした行の数に数えないこと、「10,000行」はデータ行(1行目を除く、引用符の中の改行は1件の中)の数であることを書く | #56 | merged |
| DF-5 | docs/セキュリティ.md、docs/データ構造.md | CSV のファイル、`csv` の場所 | 通常のファイルだけを読み(シンボリックリンク、パイプ、デバイスは読まない)、読み込みを 10 MB で打ち切ること。ワークスペースの相対パスは解決後にワークスペースの中に収めること。ユーザー設定の相対パスは形の違いとすること。ワークスペースの設定の絶対パスと `~/` の扱い(Q5 の回答しだい)。`csv` の場所の形の違いは案件ごと出さないこと | #56 | merged |
