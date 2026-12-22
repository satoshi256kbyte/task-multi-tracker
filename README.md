# task-multi-tracker

Backlog、GitHub、GitLab の課題を、案件ごとにまとめて見る VS Code の拡張機能です。
ガントチャートと一覧で表示します。見るだけで、課題の作成や更新はしません。

開発する人向けの説明は、[CONTRIBUTING.md](CONTRIBUTING.md) にあります。

## セットアップ

1. VS Code を用意します。
2. `.vsix` ファイルを入れます。

   ```bash
   code --install-extension <ファイル名>.vsix
   ```

   画面から入れる場合は、拡張機能の「…」メニューから「VSIX からのインストール」を選びます。
3. 次の「環境変数の設定」を終えてから、VS Code を起動し直します。

## 環境変数の設定

使うサービスの分だけ、設定します。トークンは、読み取りだけの権限で作ります。

| 環境変数 | 中身 | 作り方 |
| --- | --- | --- |
| `BACKLOG_URL` | スペースの URL。例: `https://example.backlog.com` | Backlog の URL から取る |
| `BACKLOG_API_KEY` | Backlog の API キー | Backlog の「個人設定」の「API」で登録する |
| `GITHUB_TOKEN` | GitHub のトークン | 下の「GitHub のトークン」を参照 |
| `GITHUB_API_URL` | GitHub Enterprise Server の API の URL | GitHub.com を使うなら、設定しない |
| `GITLAB_TOKEN` | GitLab のトークン | Preferences の Access Tokens で作る。権限は `read_api` |
| `GITLAB_URL` | 自分でホストする GitLab の URL | GitLab.com を使うなら、設定しない |

URL は `https://` で始めます。

### GitHub のトークン

| 使い方 | トークンの種類 | 権限 |
| --- | --- | --- |
| 課題だけを見る | fine-grained token | Repository permissions の Issues の Read-only |
| 組織の GitHub Projects の日付も見る | fine-grained token | 上に加えて、Organization permissions の Projects の Read-only |
| 個人の GitHub Projects の日付も見る | classic token | `repo` と `read:project` |

### Linux と macOS

シェルの設定ファイル(`~/.bashrc` や `~/.zshrc`)に書きます。

```bash
export BACKLOG_URL="https://example.backlog.com"
export BACKLOG_API_KEY="<APIキー>"
export GITHUB_TOKEN="<トークン>"
export GITLAB_TOKEN="<トークン>"
```

VS Code は、ターミナルから `code .` で起動します。アイコンから開くと、環境変数が届かないことがあります。

### Windows

PowerShell で、ユーザーの環境変数に入れます。

```powershell
setx BACKLOG_URL "https://example.backlog.com"
setx BACKLOG_API_KEY "<APIキー>"
setx GITHUB_TOKEN "<トークン>"
setx GITLAB_TOKEN "<トークン>"
```

設定したあと、VS Code を起動し直します。

## 案件の設定

VS Code の `settings.json` に、案件と、つなぐ先を書きます。

```json
{
  "taskMultiTracker.projects": [
    {
      "name": "案件A",
      "sources": [
        { "type": "backlog", "projectKey": "PROJ_A" },
        { "type": "github", "repo": "org/repo-a" },
        { "type": "github", "repo": "org/repo-b", "project": { "owner": "org", "number": 3 } },
        { "type": "gitlab", "projectId": 123 }
      ]
    }
  ]
}
```

| 項目 | 中身 |
| --- | --- |
| `name` | 案件の名前 |
| `backlog` の `projectKey` | Backlog のプロジェクトキー |
| `github` の `repo` | `オーナー/リポジトリ` |
| `github` の `project` | GitHub Projects から開始日と期限を取るときだけ書く。`owner` は Projects の持ち主、`number` は Projects の番号 |
| `gitlab` の `projectId` | GitLab のプロジェクト ID か、`グループ/プロジェクト` |

GitHub Projects の日付の項目は、`Start date` と `Target date` という名前で探します。
名前が違う場合は、`project` に `startField` と `dueField` を書きます。
`project` を書かない場合、GitHub の期限はマイルストーンの期日になります。

## 操作

1. 左のバーにあるアイコンを押すと、案件の一覧が出ます。
2. 案件の名前を押すと、3つのサービスを混ぜた画面が開きます。サービス名を押すと、そのサービスだけの画面になります。
3. 画面の上で、次のことができます。
   - サービスのチェックで、表示するサービスを選ぶ
   - 「ガント」と「一覧」を切り替える
   - タスクの名前を押して、元のページをブラウザで開く
4. 「更新」を押すと、前回以降に変わった課題だけを取ります。画面を開いただけでは、取りません。
5. 削除や移動した課題を反映したいときは、コマンドパレットで「Task Multi Tracker: 全部取り直す」を実行します。

取った課題は、パソコンの中に保存します。トークンは保存しません。
