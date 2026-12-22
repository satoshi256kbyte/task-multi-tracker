# 外部サービスの API

使うのは取得だけ。どのサービスにも、書き込みの API は呼ばない。

## 共通の決まり

| 決まり | 中身 |
| --- | --- |
| 1ページの件数 | 100件 |
| ページの上限 | 1回の取得で、取得元ごとに20ページ(2,000件)まで |
| 順番 | 取得元を1つずつ呼ぶ。ページも1つずつ |
| 429 | その取得元の取得をやめる。待って再試行はしない |
| タイムアウト | 1回の呼び出しで30秒 |

## 呼び先とトークン

呼び先は、設定の取得元の URL のホストから決める。トークンは、[データ構造.md](データ構造.md) の `credentials` の決まりで選ぶ。

| サービス | ホストが | API の呼び先 |
| --- | --- | --- |
| Backlog | どれでも | `https://<ホスト>/api/v2` |
| GitHub | `github.com` | REST は `https://api.github.com`、GraphQL は `https://api.github.com/graphql` |
| GitHub | それ以外(GitHub Enterprise Server) | REST は `https://<ホスト>/api/v3`、GraphQL は `https://<ホスト>/api/graphql` |
| GitLab | どれでも | `https://<ホスト>/api/v4` |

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
| `start` | `startDate` の日付の部分 |
| `due` | `dueDate` の日付の部分 |
| `url` | `https://{ホスト}/view/{issueKey}` |
| `updatedAt` | `updated` |

## GitHub

| 項目 | 中身 |
| --- | --- |
| 認証 | `Authorization: Bearer {トークン}`、`X-GitHub-Api-Version: 2022-11-28` |
| 課題(リポジトリの URL のとき) | `GET /repos/{owner}/{repo}/issues?state=all&per_page=100&page={n}` |
| 差分 | `since={ISO 8601}` |
| ページ | `Link` ヘッダーの `rel="next"` がなくなるまで |
| 除くもの | `pull_request` を持つもの(この API はプルリクエストも返す) |

| Task | GitHub の値 |
| --- | --- |
| `id` | `github:{ホスト}/{owner}/{repo}#{number}` |
| `title` | `title` |
| `status` | `state` |
| `closed` | `state` が `closed` |
| `assignee` | `assignee.login` |
| `start` | Projects の開始日の項目。リポジトリの URL のときは空 |
| `due` | Projects の期限の項目。リポジトリの URL のときは `milestone.due_on` の日付の部分 |
| `url` | `html_url` |
| `updatedAt` | `updated_at` |

### GitHub Projects の URL のとき

GitHub の課題そのものには、開始日と期限がない。Projects の URL を取得元にしたときだけ、GraphQL で Projects の課題と日付を取る。

- `organization(login:)` か `user(login:)` の `projectV2(number:)` から、`items` を100件ずつ取る。URL の `orgs` と `users` で使い分ける。
- 課題(`Issue`)だけを使う。プルリクエストと下書きは除く。
- 日付は `fieldValueByName(name:)` で、`startField` と `dueField` の名前で取る。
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
| 差分 | `updated_after={ISO 8601}` |
| ページ | 返ってきた件数が100件より少なければ終わる |

`{id}` は、URL のパス(`グループ/.../プロジェクト`)を URL エンコードしたもの。

| Task | GitLab の値 |
| --- | --- |
| `id` | `gitlab:{ホスト}/{パス}#{iid}` |
| `title` | `title` |
| `status` | `state` |
| `closed` | `state` が `closed` |
| `assignee` | `assignee.username` |
| `start` | 空(GitLab の課題には開始日がない) |
| `due` | `due_date` |
| `url` | `web_url` |
| `updatedAt` | `updated_at` |

## 全部取り直すときの並び

全部取り直すときは、続きの位置がずれないよう、作った順の古い順に取る。

| サービス | 並びの指定 |
| --- | --- |
| Backlog | `sort=created&order=asc` |
| GitHub(リポジトリ) | `sort=created&direction=asc` |
| GitHub Projects | 指定しない(`endCursor` で続ける) |
| GitLab | `order_by=created_at&sort=asc` |
