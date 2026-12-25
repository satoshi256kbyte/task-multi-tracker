# Task Multi Tracker

Backlog、GitHub、GitLab の課題と、GitHub のプルリクエスト、GitLab のマージリクエストを、案件ごとにまとめて見る
VS Code の拡張機能です。ガントチャートと一覧で表示します。見るだけで、作成や更新はしません。
プルリクエストとマージリクエストには期限がないので、ガントには棒を出さず、つながった課題の下に枝として出します。一覧には、つながりにかかわらず全部が出ます。

開発する人向けの説明は、[CONTRIBUTING.md](CONTRIBUTING.md) にあります。

## セットアップ

1. VS Code を用意します。
2. `.vsix` ファイルを手に入れます。GitHub の [Releases](https://github.com/satoshi256kbyte/task-multi-tracker/releases) にある、
   最新の版の `task-multi-tracker-<版>.vsix` です。

   GitHub CLI(`gh`)で取る場合は、次のとおりです。

   ```bash
   gh release download -R satoshi256kbyte/task-multi-tracker --pattern 'task-multi-tracker-*.vsix'
   ```

   画面から取る場合は、Releases の最新の版を開き、Assets にある `.vsix` をダウンロードします。
3. `.vsix` ファイルを入れます。`<版>` は、取ったファイル名の版に読み替えます。

   ```bash
   code --install-extension task-multi-tracker-<版>.vsix
   ```

   画面から入れる場合は、拡張機能の「…」メニューから「VSIX からのインストール」を選びます。
4. 次の「環境変数の設定」を終えてから、VS Code を起動し直します。

## 環境変数の設定

トークンだけを環境変数に入れます。トークンは、読み取りだけの権限で作ります。

| 環境変数 | 中身 | 作り方 |
| --- | --- | --- |
| `BACKLOG_API_KEY` | Backlog の API キー | Backlog の「個人設定」の「API」で登録する |
| `GITHUB_TOKEN` | github.com のトークン | 下の「GitHub のトークン」を参照 |
| `GITLAB_TOKEN` | gitlab.com のトークン | Preferences の Access Tokens で作る。権限は `read_api` |

Backlog のスペースが2つ以上ある場合や、GitHub Enterprise Server、自分でホストする GitLab を使う場合は、
好きな名前の環境変数を足し、下の「トークンの割り当て」で取得元と結び付けます。

### GitHub のトークン

| 使い方 | トークンの種類 | 権限 |
| --- | --- | --- |
| リポジトリの課題とプルリクエストを見る | fine-grained token | Repository permissions の Issues と Pull requests の Read-only |
| 組織の GitHub Projects を見る | fine-grained token | 上に加えて、Organization permissions の Projects の Read-only |
| 個人の GitHub Projects を見る | classic token | `repo` と `read:project` |

### Linux と macOS

シェルの設定ファイル(`~/.bashrc` や `~/.zshrc`)に書きます。

```bash
export BACKLOG_API_KEY="<APIキー>"
export GITHUB_TOKEN="<トークン>"
export GITLAB_TOKEN="<トークン>"
```

VS Code は、ターミナルから `code .` で起動します。アイコンから開くと、環境変数が届かないことがあります。

### Windows

PowerShell で、ユーザーの環境変数に入れます。

```powershell
setx BACKLOG_API_KEY "<APIキー>"
setx GITHUB_TOKEN "<トークン>"
setx GITLAB_TOKEN "<トークン>"
```

設定したあと、VS Code を起動し直します。

## 案件の設定

ユーザーの `settings.json`、フォルダーの `.vscode/settings.json`、`.code-workspace` のどれにも書けます。

- `projects` と `members` は、ワークスペース(`.vscode/settings.json` か `.code-workspace`)に書いてあれば、それだけを使います。なければユーザーの設定を使います。
- `credentials` は足し合わせます。同じ `urlPrefix` はワークスペースの行を使います。
- 複数のフォルダーを開いているときは、`.code-workspace` の値だけを使います。
- 制限モード(信頼していないフォルダー)では、ワークスペースの設定を使わず、ユーザーの設定だけを使います。「このフォルダーを信頼する」を押すと切り替わります。

取得元は、ブラウザで開いたときのページの URL をそのまま貼ります。

```json
{
  "taskMultiTracker.projects": [
    {
      "name": "案件A",
      "sources": [
        "https://example.backlog.com/projects/PROJ_A",
        "https://example.backlog.com/projects/PROJ_A2",
        "https://github.com/org/front",
        "https://github.com/org/api",
        { "url": "https://github.com/orgs/org/projects/3", "dueField": "期限" },
        "https://gitlab.com/group/sub/project"
      ]
    }
  ]
}
```

| 貼る URL | 見られる課題 |
| --- | --- |
| Backlog のプロジェクトのページ | そのプロジェクトの課題 |
| GitHub のリポジトリのページ | そのリポジトリの課題とプルリクエスト。課題の期限はマイルストーンの期日 |
| GitHub Projects のページ | その Projects の課題とプルリクエスト。課題は開始日と期限も |
| GitLab のプロジェクトのページ | そのプロジェクトの課題とマージリクエスト |

GitHub Projects の日付は、`Start date` と `Target date` という名前の項目から取ります。
名前が違う場合は、上の例のように `url` と一緒に `startField` と `dueField` を書きます。

### トークンの割り当て

取引先ごとに Backlog のスペース、GitHub の組織、GitLab のホストが違う場合は、それぞれのトークンを
`taskMultiTracker.credentials` で割り当てます。`urlPrefix` は、取得元の URL の頭の部分です。

```json
{
  "taskMultiTracker.credentials": [
    { "urlPrefix": "https://other.backlog.jp/", "tokenEnv": "BACKLOG_API_KEY_OTHER" },
    { "urlPrefix": "https://github.com/client-a/", "tokenEnv": "GITHUB_TOKEN_CLIENT_A" },
    { "urlPrefix": "https://github.example.co.jp/", "service": "github", "tokenEnv": "GITHUB_TOKEN_EXAMPLE" },
    { "urlPrefix": "https://gitlab.example.co.jp/", "service": "gitlab", "tokenEnv": "GITLAB_TOKEN_EXAMPLE" }
  ]
}
```

| 項目 | 中身 |
| --- | --- |
| `urlPrefix` | 取得元の URL の頭の部分。`/` で終わる。複数が当てはまるときは、一番長いものを使う |
| `service` | `backlog`、`github`、`gitlab` のどれか。下の表にないホストでは必ず書く |
| `tokenEnv` | トークンを入れた環境変数の名前 |

どれにも当てはまらない取得元は、次の環境変数を使います。

| ホスト | 使う環境変数 |
| --- | --- |
| `*.backlog.com`、`*.backlog.jp` | `BACKLOG_API_KEY` |
| `github.com` | `GITHUB_TOKEN` |
| `gitlab.com` | `GITLAB_TOKEN` |

### 案件ごとのトークン

案件に `key`(大文字、数字、`_` で32文字まで)を書くと、環境変数の名前の後ろに `_<key>` を付けた名前を先に探します。
なければ元の名前を使います。例: `key` が `ACME` の案件は、`GITHUB_TOKEN_ACME`、なければ `GITHUB_TOKEN`。
`credentials` の `tokenEnv` も同じです(`BACKLOG_API_KEY_OTHER_ACME`)。`key` がない案件は元の名前だけを使います。

```json
{ "name": "案件A", "key": "ACME", "sources": ["https://github.com/org/front"] }
```

### 新しい送り先の確かめ

ワークスペースの設定だけで決まった、新しい「ホストと環境変数」の組へトークンを送る前に、ダイアログで確かめます。
「送る」を選ぶと、次からは聞きません。「送らない」か閉じると、その取得元は取りません。ユーザーの設定と、
上の表のホスト(`github.com`、`gitlab.com`、`*.backlog.com`、`*.backlog.jp`)は聞きません。

## 操作

1. 左のバーにあるアイコンを押すと、案件の一覧が出ます。
2. 案件の名前を押すと、全部の取得元を混ぜた画面が開きます。サービス名を押すとそのサービスだけ、
   リポジトリやプロジェクトの名前を押すとそれだけの画面になります。
3. 画面の上で、次のことができます。
   - サービスのチェックで、表示するサービスを選ぶ
   - 「ガント」と「一覧」を切り替える
   - タスクの名前を押して、元のページをブラウザで開く
4. 「更新」を押すと、前回以降に変わった課題だけを取ります。画面を開いただけでは、取りません。
5. 削除や移動した課題を反映したいときは、コマンドパレットで「Task Multi Tracker: 全部取り直す」を実行します。

取った課題は、パソコンの中に保存します。トークンは保存しません。
