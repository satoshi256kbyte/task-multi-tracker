# 外部サービスの API

使うのは取得だけ。どのサービスにも、書き込みの API は呼ばない。

## 共通の決まり

| 決まり | 中身 |
| --- | --- |
| 1ページの件数 | 100件 |
| ページの上限 | 1回の取得で、取得元ごとに20ページ(2,000件)まで |
| 順番 | 取得元を1つずつ呼ぶ。ページも1つずつ |
| 上限 | 下の「呼び出しの上限」で判定する。その取得元の取得をやめる。待って再試行はしない |
| タイムアウト | 1回の呼び出しで30秒 |

## 呼び出しの上限

どのサービスも、1分や1時間あたりの呼び出しの数に上限がある。上限に当たる前に止まり、上限に当たったら、待つ時間を伝える。

| サービス | 残りの数 | 戻る時刻 | 待つ秒数 |
| --- | --- | --- | --- |
| GitHub | `x-ratelimit-remaining` | `x-ratelimit-reset`(UTC のエポック秒) | `retry-after` |
| GitLab | `RateLimit-Remaining` | `RateLimit-Reset`(エポック秒) | `Retry-After`(429 のとき) |
| Backlog | `X-RateLimit-Remaining` | `X-RateLimit-Reset`(UNIX 時間) | なし |

出典: [GitHub](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)、
[GitLab](https://docs.gitlab.com/administration/settings/user_and_ip_rate_limits/)、
[Backlog](https://developer.nulab.com/ja/docs/backlog/rate-limit/)。

- **上限の判定:** 次のどれかなら、上限に当たったとする。
  - 状態の番号が 429。
  - 状態の番号が 403 で、残りの数が 0。GitHub は、上限を超えると 403 か 429 を返すため。
  - 状態の番号が 403 で、待つ秒数のヘッダーがある(GitHub)。GitLab は、`Retry-After` を 429 のときだけ返すので、GitLab の 403 は、ヘッダーがあっても上限にしない。
  - 上のどれでもない 403 は、権限の誤りとして扱う。
- **残りが 0 のとき:** その返事の中身は使う。その取得元の、あとの呼び出し(次のページ、コメント、状態)はやめる。
  取れた分は統合し、取りきれていないものとして扱い、案内を出す。`fetchedAt` を進めないのは、課題の取得が止まったときだけ。
  コメントや状態の取得が止まっても、課題が取れていれば `fetchedAt` は進める([全体構成.md](全体構成.md#更新))。
- **同じ取得元を使う複数の案件:** 1回の更新の中で、上限に当たったあと、その取得元を使う別の案件の呼び出しも、同じようにやめる。
  待つ時間が残っていても、利用者が更新を押せば、その取得元を呼ぶ。
- **待つ時間:** 待つ秒数があればそれを、なければ戻る時刻と今の差を、分に切り上げる(1分に満たなければ 1 分)。
  数でない値、過去の時刻、24時間より先の値は使わず、時間は伝えない。
- 待って自動で再試行はしない。利用者が、時間をおいて更新を押す。
- **呼び出しの数:** 取得元ごとに、1回の取得で呼んだ数を、出力チャネルに1行で出す。
  形は「{取得元の名前}: 呼び出し {n} 回(課題 {a}、状態 {b}、コメント {c})」。残りの数が分かるときは、「、残り {x}」を添える。{x} は、最後に読めた返事の値で、0 以上の整数のときだけ付ける。
  URL、URL のクエリ、トークンは入れない。取得元の名前は、画面に出すものと同じで、ホストとパスだけから作る。

## 呼び先とトークン

呼び先は、設定の取得元の URL のホストから決める。トークンは、[データ構造.md](データ構造.md) の `credentials` の決まりで選ぶ。

| サービス | ホストが | API の呼び先 |
| --- | --- | --- |
| Backlog | どれでも | `https://<ホスト>/api/v2` |
| GitHub | `github.com` | REST は `https://api.github.com`、GraphQL は `https://api.github.com/graphql` |
| GitHub | それ以外(GitHub Enterprise Server) | REST は `https://<ホスト>/api/v3`、GraphQL は `https://<ホスト>/api/graphql` |
| GitLab | どれでも | `https://<ホスト>/api/v4` |

### 呼び先の上書き

E2E で偽のサーバーに向けるため、API の呼び先は環境変数で上書きできる。設定の画面と `PUT /api/settings` では上書きできない。
トークンは、上の表の決まりで選ぶ(取得元の URL のホストで決める)。上書きしても、選び方は変わらない。

| 環境変数 | 上書きするもの |
| --- | --- |
| `BACKLOG_API_BASE_URL` | Backlog の `https://<ホスト>/api/v2` |
| `GITHUB_API_BASE_URL` | GitHub の REST の呼び先 |
| `GITHUB_GRAPHQL_URL` | GitHub の GraphQL の呼び先 |
| `GITLAB_API_BASE_URL` | GitLab の `https://<ホスト>/api/v4` |

- 値は、末尾の `/` なしの URL。ホストが `127.0.0.1` か `localhost` の `http://` か、`https://` だけを受け付ける([セキュリティ.md](セキュリティ.md#通信先))。
- 上書きしたときの「同じホスト」の判定(リダイレクトと次のページ)は、上書きした URL のホストで行う。
- 設定されていなければ、上の表のとおり。製品のコードに、テストのための分岐は入れない。この環境変数が、テストのための唯一の入口になる。
- E2E での使い方は [品質.md](品質.md#github-と-gitlab-の偽のサーバー) にある。

## Backlog

| 項目 | 中身 |
| --- | --- |
| 認証 | クエリの `apiKey` |
| プロジェクト | URL のプロジェクトキーで `GET /projects/{projectKey}` を呼び、ID を取る |
| 課題 | `GET /issues?projectId[]={id}&count=100&offset={n}&sort=updated&order=desc` |
| 差分 | `updatedSince={YYYY-MM-DD}` |
| ページ | `offset` を100ずつ進め、100件より少なければ終わる |

`updatedSince` は日付単位なので、前回と同じ日に変わった課題は、もう一度取る。統合で上書きされるので問題ない。

| Task | Backlog の値 |
| --- | --- |
| `id` | `backlog:{ホスト}/{issueKey}` |
| `title` | `summary` |
| `status` | `status.name` |
| `closed` | `status.id` が 4(完了) |
| `assignee` | `assignee.name` |
| `tags` | `category[].name`(カテゴリー)。追加の呼び出しはしない |
| `milestone` | `milestone[0].name`。複数あるときは、応答の最初の1つ([公式](https://developer.nulab.com/docs/backlog/api/2/get-issue-list/)の応答は、`milestone` を配列で返す) |
| `start` | `startDate` の日付の部分 |
| `due` | `dueDate` の日付の部分 |
| `closedAt` | 取れない(`null`)。課題の応答に完了日の項目がない([公式](https://developer.nulab.com/docs/backlog/api/2/get-issue/))。履歴を読むための呼び出しは増やさない |
| `url` | `https://{ホスト}/view/{issueKey}` |
| `updatedAt` | `updated` |

## Backlog の CSV

Backlog の API キーは、権限を細かく絞れない。そのため、API キーを渡さずに使えるよう、課題の一覧を書き出した CSV も読めるようにする。
利用者は、Backlog の課題の検索画面から、CSV(コメントあり)を書き出す([公式](https://help-center.backlog.com/%E8%AA%B2%E9%A1%8C%E3%81%AE%E4%B8%80%E8%A6%A7%E3%82%92%E5%87%BA%E5%8A%9B%E3%81%A7%E3%81%8D%E3%81%BE%E3%81%99%E3%81%8B%EF%BC%9F-6a42f89957ebebf6f60e23e8))。
書き出しは利用者が行い、アプリは書き出さない。

| 項目 | 中身 |
| --- | --- |
| 通信 | しない。ファイルを読むだけ |
| 文字の形 | まず UTF-8(先頭の BOM は外す)で読み、正しく読めなければ Shift_JIS(cp932)で読む。実物は Shift_JIS だった |
| 改行 | 行の区切りは LF と CRLF のどちらも受け付ける。値の中の改行は、文字の `\n` で書かれているので、改行に戻してから読む |
| 1行目 | 列の名前。次の列がなければ、形の違いとして扱う: `キー`、`件名`、`状態ID`、`状態`、`担当者`、`開始日`、`期限日`、`更新日` |
| コメント | `コメント1`、`コメント2`…の列。値は「日時 書いた人」の行と本文。コメントは1課題200件まで(公式の上限) |
| 大きさ | 10 MB まで、データ行(1行目を除く)は10,000行まで。超えたら読まない。読み込みも 10 MB で打ち切る |

| Task | CSV の列 |
| --- | --- |
| `id` | `backlog:{ホスト}/{キー}`(ホストは設定の URL から) |
| `title` | `件名` |
| `status` | `状態` |
| `closed` | `状態ID` が 4(完了) |
| `assignee` | `担当者`(空なら `null`) |
| `tags` | `カテゴリー名` |
| `milestone` | `マイルストーン` |
| `start` | `開始日`(`YYYY/MM/DD` を `YYYY-MM-DD` に) |
| `due` | `期限日`(同じ) |
| `closedAt` | 取れない(`null`) |
| `url` | `https://{ホスト}/view/{キー}` |
| `updatedAt` | `更新日`(`YYYY/MM/DD HH:MM`)。時差の印がないので、PC の時差の時刻として読む |
| `refs` | `件名` と `詳細` |
| `commentRefs` | `コメントN` のすべて |

- `カテゴリー名` と `マイルストーン` に複数の値があるときの区切りは、公式で確かめられていない。実装の最初に、実物の書き出しで確かめ、この文書に足す。
  確かめるまでは、列の値を、そのまま1つのタグ(マイルストーン)として扱う。
- 次の行は飛ばし、飛ばした行の数に数える。
  - `キー` が `<プロジェクトキー>-<番号>` の形でない。
  - `キー` のプロジェクトキーが、設定の URL のプロジェクトキーと違う(別のプロジェクトの書き出しを読み違えないため)。
  - `件名` が空。
  - `状態ID` が整数でない。
  - `更新日` が空か、決まった形でない(`updatedAt` は空にできないため)。
  - `開始日`、`期限日` が、空でなく、決まった形でもない。空の `開始日`、`期限日` は `null` にする。
- 同じ `キー` が2行あれば、`更新日` が新しい方を使う。重なりで外れた行は、飛ばした行の数に数えない。
- データ行が0件(1行目だけ)のときは、その取得元の課題を0件で置き換える。
- データ行があるのに、1行も使えなかったときは、形の違いとして、前回のまま残す。別のプロジェクトの CSV を置いて、課題が全部消えるのを防ぐため。
- `更新日` の時差は、公式で確かめられていない。並べ替えと統合の向きにだけ使い、画面には出さない。
- 読めなかった行は飛ばし、飛ばした行の数だけを伝える。値は伝えない。

## GitHub

| 項目 | 中身 |
| --- | --- |
| 認証 | `Authorization: Bearer {トークン}`、`X-GitHub-Api-Version: 2022-11-28` |
| 課題とプルリクエスト(リポジトリの URL のとき) | `GET /repos/{owner}/{repo}/issues?state=all&per_page=100&page={n}` |
| 差分 | `since={ISO 8601}` |
| ページ | `Link` ヘッダーの `rel="next"` がなくなるまで |

この API は、課題とプルリクエストを両方返す。`pull_request` を持つものがプルリクエストで、
マージ済みかは `pull_request.merged_at` で分かる
([REST API の Issues](https://docs.github.com/en/rest/issues/issues?apiVersion=2022-11-28))。
1回の呼び出しで両方が取れるので、プルリクエストのために呼び出しを増やさない。

| Task | 課題 | プルリクエスト |
| --- | --- | --- |
| `id` | `github:{ホスト}/{owner}/{repo}#{number}` | 同じ(課題とプルリクエストは同じ番号の並びを使う) |
| `kind` | `issue` | `pull_request` |
| `title` | `title` | `title` |
| `status` | `state` | `pull_request.merged_at` があれば `merged`、なければ `state`。`state` が `open` で `draft` が true のときだけ `draft`(閉じた下書きは `closed`) |
| `closed` | `state` が `closed` | `state` が `closed`(マージ済みを含む) |
| `assignee` | `assignee.login` | `assignee.login` |
| `tags` | `labels`(文字列か、オブジェクトの `name`) | 同じ |
| `milestone` | `milestone.title`(なければ空) | 同じ |
| `start` | Projects の開始日の項目。リポジトリの URL のときは空 | 空 |
| `due` | Projects の期限の項目。リポジトリの URL のときは `milestone.due_on` の日付の部分 | 空 |
| `closedAt` | `closed` が true のとき `closed_at` の日付の部分。ほかは `null` | 空 |
| `url` | `html_url` | `html_url` |
| `updatedAt` | `updated_at` | `updated_at` |

プルリクエストは、マイルストーンや Projects に日付があっても、`start` と `due` を空にする。期限の考えがないためで、
ガントチャートには自分の棒を出さない。つながった課題の下に枝として出す([画面構成.md](画面構成.md#課題の画面))。

### GitHub Projects の URL のとき

GitHub の課題そのものには、開始日と期限がない。Projects の URL を取得元にしたときだけ、GraphQL で Projects の課題と日付を取る。

- `organization(login:)` か `user(login:)` の `projectV2(number:)` から、`items` を100件ずつ取る。URL の `orgs` と `users` で使い分ける。
- 課題(`Issue`)とプルリクエスト(`PullRequest`)を使う。下書き(`DraftIssue`)は除く。
- プルリクエストは、日付の項目を使わない。状態は、リポジトリの取得元と同じ値になるよう、次のとおり決める。

| Projects の値 | `status` | `closed` |
| --- | --- | --- |
| `state` が `MERGED` | `merged` | true |
| `state` が `CLOSED` | `closed` | true |
| `state` が `OPEN` で `isDraft` が true | `draft` | false |
| `state` が `OPEN` で `isDraft` が false | `open` | false |

- ラベルとマイルストーンは、`Issue` と `PullRequest` の `labels(first: 50) { nodes { name } }` と `milestone { title }` で、同じ呼び出しの中で取る。
- 日付は `fieldValueByName(name:)` で、`startField` と `dueField` の名前で取る。
  課題の完了日は、`closed` が true のとき `Issue` の `closedAt` の日付の部分を使う。ほかは `null`。
- Projects には差分の取り方がないため、更新でも毎回全部を取る。ページの上限は共通の決まりに従う。
- 同じ課題が、リポジトリの URL と Projects の URL の両方から来たら、1つにまとめる。日付は Projects の値を使う。

トークンの権限は、組織の Projects なら fine-grained のトークンの Organization permissions の Projects の Read。
個人の Projects は classic のトークンの `read:project` が要る
([GitHub Agentic Workflows の説明](https://github.github.com/gh-aw/reference/auth-projects/)による)。

## GitLab

| 項目 | 中身 |
| --- | --- |
| 認証 | `PRIVATE-TOKEN: {トークン}` |
| 課題 | `GET /api/v4/projects/{id}/issues?scope=all&per_page=100&page={n}` |
| マージリクエスト | `GET /api/v4/projects/{id}/merge_requests?state=all&per_page=100&page={n}` |
| 差分 | どちらも `updated_after={ISO 8601}` |
| ページ | 返ってきた件数が100件より少なければ終わる |
| 順番 | 課題を取り終えてから、マージリクエストを取る |

`{id}` は、URL のパス(`グループ/.../プロジェクト`)を URL エンコードしたもの。
GitLab は、課題とマージリクエストを別の API で返す
([Merge requests API](https://docs.gitlab.com/api/merge_requests/))。課題とマージリクエストは別の番号の並び(`iid`)なので、
`id` に種類を入れて見分ける。

| Task | 課題 | マージリクエスト |
| --- | --- | --- |
| `id` | `gitlab:{ホスト}/{パス}#{iid}` | `gitlab:{ホスト}/{パス}!{iid}` |
| `kind` | `issue` | `merge_request` |
| `title` | `title` | `title` |
| `status` | `state` | `state`(`opened`、`closed`、`locked`、`merged`)。`draft` が true で `opened` なら `draft` |
| `closed` | `state` が `closed` | `state` が `closed` か `merged` |
| `assignee` | `assignee.username` | `assignee.username` |
| `tags` | `labels`(名前の文字列の配列) | 同じ |
| `milestone` | `milestone.title`(なければ空) | 同じ |
| `start` | 空(GitLab の課題には開始日がない) | 空 |
| `due` | `due_date` | 空 |
| `closedAt` | `closed` が true のとき `closed_at` の日付の部分。ほかは `null` | 空 |
| `url` | `web_url` | `web_url` |
| `updatedAt` | `updated_at` | `updated_at` |

### ページの上限と続き

ページの上限(20ページ)は、課題とマージリクエストを合わせて数える。上限に届いたときの続きの位置には、
どちらの途中かも覚える([データ構造.md](データ構造.md#控えsqlite))。

## 開いているプルリクエストとマージリクエストの状態(承認、CI、競合)

承認、CI、競合は、プルリクエストそのものの更新の時刻が変わらなくても変わる(CI が終わったときなど)。
そのため差分では取らず、更新と全部取り直しのたびに、開いているものだけを読み直す。課題とプルリクエストを取り終えたあとに、
取得元ごとに GraphQL でまとめて読む。プルリクエストごとには呼ばない。

| サービス | 呼び方 |
| --- | --- |
| GitHub(リポジトリ) | `repository(owner:, name:)` の `pullRequests(states: OPEN, first: 100, after:)` |
| GitHub(Projects の URL) | Projects の `items` の取得で、`PullRequest` に下の項目を足す。呼び出しは増えない |
| GitLab | `project(fullPath:)` の `mergeRequests(state: opened, first: 100, after:)` |

GitHub の項目([PullRequest](https://docs.github.com/en/graphql/reference/objects#pullrequest)):

| 値 | 項目 | 決め方 |
| --- | --- | --- |
| `approval` | `latestOpinionatedReviews(first: 100)` の `state` | 1つでも `CHANGES_REQUESTED` があれば `changes_requested`。なければ、1つでも `APPROVED` があれば `approved`。どちらもなければ `none` |
| `ci` | `commits(last: 1)` の `commit.statusCheckRollup.state` | `SUCCESS` は `success`。`FAILURE` と `ERROR` は `failure`。`PENDING` と `EXPECTED` は `running`。`statusCheckRollup` が `null` なら `null`(CI なし) |
| `conflict` | `mergeable` | `CONFLICTING` は true、`MERGEABLE` は false、`UNKNOWN`(計算中)は `null` |

`reviewDecision` は使わない。承認を必須にしていないリポジトリでは `null` になり、承認されても分からないため。

GitLab の項目([MergeRequest](https://docs.gitlab.com/api/graphql/reference/#mergerequest)):

| 値 | 項目 | 決め方 |
| --- | --- | --- |
| `approval` | `reviewers` の `mergeRequestInteraction.reviewState`、`approvedBy(first: 1)` | 1人でも `REQUESTED_CHANGES` なら `changes_requested`。なければ、`approvedBy` が1人以上なら `approved`。どちらもなければ `none` |
| `ci` | `headPipeline.status` | `SUCCESS` は `success`。`FAILED` は `failure`。`CREATED`、`WAITING_FOR_RESOURCE`、`PREPARING`、`WAITING_FOR_CALLBACK`、`PENDING`、`RUNNING`、`SCHEDULED` は `running`。それ以外(`CANCELED`、`CANCELING`、`SKIPPED`、`MANUAL`)と、`headPipeline` が `null` は `null` |
| `conflict` | `conflicts` | そのまま |

`approved`(承認のルールを満たしたか)は使わない。承認のルールがないと、だれも承認していなくても true になるため。

- ページは、課題のページとは別に数え、取得元ごとに1回の取得で20ページ(2,000件)まで。上限に届いたら、そこまでを使う。
  読めなかったものは、`review` を `null` にする(画面では「不明」)。
  GitHub の Projects の URL の取得元は、状態を `items` と一緒に読むので、状態のページは別に数えず、`items` のページの上限に従う。
- GraphQL は、HTTP 200 でも、本文の `errors` に失敗を入れることがある。`errors` があれば、その取得元の状態の取得は失敗として扱う。
  `errors` の文面は、画面、ログ、エラーの文に入れない。
- 呼び出しの上限や通信の失敗では、その取得元の状態の取得だけをやめる。課題の取得は成功のまま残し、開いているものの `review` を `null` にする。
- 呼び先は、課題の取得と同じホストだけ。トークンも同じものを使う。
- トークンの権限(実装のときに確かめる): GitHub の fine-grained token で、`statusCheckRollup` を読むのに、
  Pull requests の Read-only のほかに Commit statuses の Read-only が要るか。要るなら README の権限の表に足す。
  GitLab は今の `read_api` で読める見込み。

## 全部取り直すときの並び

全部取り直すときは、続きの位置がずれないよう、作った順の古い順に取る。

| サービス | 並びの指定 |
| --- | --- |
| Backlog | `sort=created&order=asc` |
| GitHub(リポジトリ) | `sort=created&direction=asc` |
| GitHub Projects | 指定しない(`endCursor` で続ける) |
| GitLab(課題とマージリクエスト) | `order_by=created_at&sort=asc` |

## 本文とコメント(つながりを見つけるため)

プルリクエストやマージリクエストと課題のつながりは、題名、本文、コメントにある参照から見つける
([データ構造.md](データ構造.md#タスクのつながり))。サービスの正式なつながりの API は使わない。

- **題名と本文:** 課題とプルリクエストの一覧の呼び出しに入っているので、呼び出しは増えない。
  本文は、Backlog が `description`、GitHub が `body`、GitLab が `description`。GitLab のマージリクエストは、`source_branch` も読む。
- **コメント:** 課題ごとに呼ばず、取得元の単位でまとめて取る。課題の数が増えても、呼び出しの数が増えにくいため。

| サービス | まとめて取る呼び方 | 続きの位置(`commentsSince`) |
| --- | --- | --- |
| Backlog | `GET /projects/{projectKey}/activities?activityTypeId[]=3&count=100&order=asc&minId={n}`。`activityTypeId` の 3 は「課題にコメント」。課題キーは `project.projectKey` と `content.key_id` から `{projectKey}-{key_id}` で作り、文は `content.comment.content` | 最後に読んだ活動の ID |
| GitHub(リポジトリ) | `GET /repos/{owner}/{repo}/issues/comments?sort=updated&direction=asc&per_page=100&since={続きの位置}`。課題とプルリクエストのコメントが一緒に返る([REST API の Issue comments](https://docs.github.com/en/rest/issues/comments))。どのタスクのコメントかは、各コメントの `issue_url` の番号で決める | 最後に読んだコメントの `updated_at` |
| GitHub(Projects の URL) | 取らない。題名と本文だけで見つける | なし |
| GitLab | GraphQL(`POST https://<ホスト>/api/graphql`)で、`project(fullPath:)` の課題とマージリクエストを、更新の古い順に20件ずつ取り、それぞれの `notes` を100件まで一緒に取る(1回の問い合わせの複雑さの上限を超えないため)。システムが作ったメモ(`system` が true)は読まない | 最後に読んだ課題かマージリクエストの `updatedAt`。課題とマージリクエストの2つで上限に届いたときは、止まった側の最後の `updatedAt`。両方で止まったときは、古い方 |

- コメントのページは、課題のページとは別に数え、取得元ごとに1回の取得で20ページまで。
  上限に届いたら、そこまでを使い、読んだところまでを続きの位置に残す。次の更新が、そこから続ける。
  課題と違い、更新を押すだけで続きが読める。
- 呼び出しの上限や通信の失敗では、その取得元のコメントの取得だけをやめる。課題の取得は成功のまま残し、続きの位置は進めない。
- 呼び先は、課題の取得と同じホストだけ。トークンも同じものを使う。
