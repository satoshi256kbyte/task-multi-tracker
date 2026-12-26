# task-multi-tracker Constitution

## Core Principles

### I. トークンを守る

- Backlog、GitHub、GitLab のトークンと API キーは、環境変数だけに置く(MUST)。
- トークンを、コード、設定ファイル、ログ、エラーメッセージ、保存した控えに書かない(MUST NOT)。
- Backlog の API キーは URL に入るため、失敗時のメッセージに URL を出さない(MUST NOT)。
- 画面に出す文字は、HTML として解釈させない。`textContent` で入れる(MUST)。

理由: 3つのサービスの認証情報を1か所で扱うため、1つ漏れると全部の課題が読まれる。

### II. 読み取り専用にする

- 外部サービスへの操作は、取得だけにする(MUST)。課題の作成、更新、削除はしない(MUST NOT)。
- トークンの権限は、読み取りだけにする(MUST)。GitHub は Issues の読み取り、GitLab は `read_api`。
- 画面から開く外部のリンクは、`https://` だけにする(MUST)。

理由: 読み取り専用なら、バグや誤操作で本物の課題を壊さない。

### III. API は更新ボタンを押したときだけ叩く

- 画面は、保存した控えから出す(MUST)。起動時や画面を開いたときに、API を叩かない(MUST NOT)。
- 更新ボタンは、前回以降の更新分だけを取る(MUST)。全件の取り直しは、別のコマンドにする。
- 1回の更新で取るページ数に上限を付ける(MUST)。
- 更新に失敗したサービスは、前回の控えを残し、エラーを画面に出す(MUST)。
- 自動の定期更新は置かない。

理由: 3つのサービスの API に、無駄な負荷をかけない。

### IV. ビジネスロジックのユニットテストとE2Eテストを必須にする

- 3サービスの課題を共通の形にそろえる処理と、控えの差分の統合には、ユニットテストを書く(MUST)。
- Web 画面と MCP の動きには、E2Eテストを書く(MUST)。外部サービスの API は、テスト用の返事に差し替えてよい。差し替えた範囲は、テストの説明に書く(MUST)。
- 入力の幅が広い決まり(そろえる処理、統合、並べ替え)には、プロパティベーステストも書く(MUST)。
- E2E のテストは、`docs/機能-*.md` のシナリオに1つずつ対応させる(MUST)。
- 製品のコードに、テストのための分岐を入れない(MUST NOT)。
- スクリプトや文書の中身を読むテスト、自前の検査用シェルは作らない(MUST NOT)。

理由: 守るべきなのは業務の振る舞いで、検査のための検査は保守の負担を増やすだけになる。

### V. 品質ゲートを省略しない

- 型検査、リンター、フォーマッター、ユニットテスト、プロパティベーステスト、カバレッジ、ミューテーションテスト、
  E2Eテスト、markdownlint-cli2、gitleaks、SCA(OSV-Scanner)、SAST(CodeQL)を、
  すべての変更で通す(MUST)。
- SCA と SAST は、コードが変わらなくても週に1回動かす(MUST)。脆弱性を見逃す場合は、理由と見直す日を残す(MUST)。
- カバレッジとミューテーションテストのしきい値は、`docs/品質.md` に書き、設定で強制する(MUST)。
- GitHub Actions のワークフローを書く場合は actionlint、シェルを書く場合は shellcheck も通す(MUST)。
- 検査には一般的なツールを使い、版を固定する(MUST)。自前の検査は、一般的なツールで代えられない理由を記録できる場合だけ作る(MUST)。
- 検査の合否は終了コードで判定する(MUST)。
- Spec Kit の品質ゲート(`/speckit.clarify`、`/speckit.checklist`、`/speckit.analyze`)は、機能ごとに必ず実行する(MUST)。

理由: AI に実装を任せる前提では、機械で確かめられる品質ゲートが唯一の歯止めになる。

### VI. シンプルさを保つ

- 個人で使う Web アプリにする。1つのコンテナで動かし、イメージはレジストリに公開しない(MUST NOT)。
- サーバーは1つのコンテナの1プロセスにする。フロントエンドとバックエンドは分けない(MUST NOT)。
- データベースには、このアプリ自身の設定だけを入れる(MUST)。課題とトークンは入れない(MUST NOT)。
  課題の控えは JSON ファイル1つにする。
- MCP は、課題を読み取るだけにする(MUST)。設定は変えられない(MUST NOT)。設定を変えるのは、Web 画面だけにする。
- いまは、同じホストの上でだけ使う。認証は置かず、ホスト側の公開は `127.0.0.1` だけにする(MUST)。
  あとで AWS に置くときに認証を足せる作りにする(MUST)。
- 必要になるまで機能を足さない(YAGNI)。複数人向けの OAuth、課題の書き戻し、自動の同期は、いまは入れない。

理由: 個人用のツールなので、動かす部品と運用の手間を最小にする。

## 技術スタックの制約

| 分野 | 採用 |
| --- | --- |
| 言語 | TypeScript |
| ランタイム | Node.js 26 |
| パッケージ管理 | pnpm(Corepack で起動し、`packageManager` と `.tool-versions` で版を固定) |
| 動く場所 | Docker の1つのコンテナ(Node.js のサーバー1プロセスが、Web 画面と MCP を出す) |
| サーバー | Hono |
| 画面 | Preact、Vite |
| データベース | SQLite(`better-sqlite3`) |
| MCP | 公式の MCP SDK(Streamable HTTP だけ。stdio は使わない) |
| ビルド | esbuild、Vite |
| 配り方 | 手元でイメージをビルドして動かす(レジストリには公開しない) |
| 外部サービス | Backlog API、GitHub の REST と GraphQL、GitLab API |
| 認証 | 環境変数のトークン |
| CI | GitHub Actions(AWS には接続しない) |
| 品質 | ESLint、Prettier、Vitest、fast-check、MSW、StrykerJS、Playwright(E2E)、PDD Kit |

版と選んだ理由は `docs/技術スタック.md` に書く。

- 外部サービスの呼び出しは、Node.js 標準の `fetch` を使う。
- 3サービスの課題は、共通のタスクの形にそろえてから画面に渡す(MUST)。

## 開発の流れと品質ゲート

1. 機能ごとに、Spec Kit の順番で進める。`/speckit.specify`、`/speckit.clarify`、`/speckit.plan`、`/speckit.checklist`、`/speckit.tasks`、`/speckit.analyze`、`/speckit.implement`。
2. 変更は作業ブランチで行い、main への PR で取り込む。main へ直接 push しない(MUST NOT)。
3. PR の作成と更新で、GitHub Actions が品質ゲートを実行する。
4. テストは先に書いて、失敗(赤)を確かめてから実装する。
5. 製品の振る舞いを変えるときは、先に `docs/` の製品の記述を変える。仕様の要件には、シナリオの id を書く。

## Governance

- この文書は、リポジトリの他の決まりより優先する。
- 変更は PR で行い、変更の理由を PR に書く。
- 版は次の決まりで上げる。原則の削除や意味の変更は MAJOR、原則や節の追加は MINOR、言い回しの修正は PATCH。
- 各 PR のレビューでは、この文書に反していないかを確かめる。反する場合は、PR で理由を示し、先にこの文書を変える。
- 機能の仕様と計画は `specs/` に置き、`/speckit.analyze` でこの文書との食い違いを確かめる。

**Version**: 2.0.0 | **Ratified**: 2026-12-22 | **Last Amended**: 2026-12-26
