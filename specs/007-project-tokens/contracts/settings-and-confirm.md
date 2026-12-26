# Contract: 設定とダイアログ

この拡張機能が外へ出す約束。VS Code の設定と、モーダルのダイアログ。正本は [docs/データ構造.md](../../../docs/データ構造.md) と
[docs/セキュリティ.md](../../../docs/セキュリティ.md#設定の置き場所と理由)。

## 設定(`package.json`)

| 設定 | `scope` | 置ける場所 |
| --- | --- | --- |
| `taskMultiTracker.projects` | `window` | ユーザーの設定、`.vscode/settings.json`、`.code-workspace` |
| `taskMultiTracker.credentials` | `window` | 同上 |
| `taskMultiTracker.members` | `window` | 同上 |

`projects` の項目に `key`(文字列、`^[A-Z0-9_]{1,32}$`)を足す。

```json
"capabilities": {
  "untrustedWorkspaces": {
    "supported": "limited",
    "description": "信頼していないフォルダーでは、フォルダーの設定の案件、トークンの割り当て、対応表を使いません。",
    "restrictedConfigurations": [
      "taskMultiTracker.projects",
      "taskMultiTracker.credentials",
      "taskMultiTracker.members"
    ]
  }
}
```

## 読み分けの表

| 設定 | ワークスペースの設定(信頼している) | なし、または制限モード |
| --- | --- | --- |
| `projects` | それだけを使う(空の配列も「ある」) | ユーザーの設定 |
| `members` | それだけを使う | ユーザーの設定 |
| `credentials` | ユーザーの行と足し合わせる。同じ `urlPrefix` はワークスペースの行、それ以外は一番長い `urlPrefix` | ユーザーの行だけ |

マルチルートは `.code-workspace` の値だけを使い、各フォルダーの `.vscode/settings.json` の3つは使わない。

## ダイアログ

| 項目 | 中身 |
| --- | --- |
| 種類 | モーダル(`showWarningMessage` の `modal: true`) |
| 文 | 「このフォルダーの設定は、環境変数 {名前} のトークンを {ホスト} に送ります。送りますか」 |
| 選択肢 | 「送る」「送らない」。閉じると「送らない」と同じ |
| {名前} | 実際に送る環境変数の名前(`GITHUB_TOKEN_ACME` など)。値は出さない |
| {ホスト} | 解析したあとのホスト名とポート(punycode のまま、省略しない)。253文字を超えるときは、出さずに「送らない」と同じ扱い |
| 回数 | 1回の更新で、組ごとに1回。答えはその更新の間、同じ組の取得元すべてに使う |
| 「送る」のあと | 組を `workspaceState` に覚える。次からは聞かない |
| 「送らない」のあと | 取得元は取りに行かない。通知は組ごとに1回で、その組を使う取得元の名前をまとめる。覚えない |

トークンは、確かめの前にどこへも送らない。

## 通知の文

| 場面 | 文に入れるもの | 入れないもの |
| --- | --- | --- |
| `key` の形が違う、重なる | 案件名、`projects[1].key` のような場所 | `key` の値、設定の値 |
| 環境変数がない | 探した名前(`_<キー>` 付きと元の名前) | 値 |
| 送らなかった | 取得元の名前、環境変数の名前、ホスト | 値、URL のパスとクエリ |
