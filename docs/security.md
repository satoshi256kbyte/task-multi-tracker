# セキュリティ

決まりの元は [constitution](../.specify/memory/constitution.md) の原則 I と II。ここには作り方を書く。

## トークン

| 決まり | 作り方 |
| --- | --- |
| 環境変数だけに置く | `src/config/env.ts` だけが `process.env` を読む。他のモジュールは、そこから受け取る |
| ログに出さない | 出力チャネルに書く前に、トークンの値を `***` に置き換える |
| エラーに出さない | エラーの文は、サービス名、つなぎ先、HTTP の状態の番号だけで作る |
| 控えに入れない | 控えの型(`CacheFile`)にトークンの項目を持たない |
| 読み取りだけの権限 | README で、読み取りだけの権限の作り方を案内する |

Backlog の API キーは URL のクエリに入る。だから、`fetch` が投げたエラーの文(URL を含むことがある)は、そのまま出さない。

## 通信先

- 通信先は、環境変数の `BACKLOG_URL`、`GITHUB_API_URL`、`GITLAB_URL` の3つのホストだけ。
- URL は `https://` だけを受け付ける。例外は、ホストが `127.0.0.1` か `localhost` の `http://` で、E2E の偽の API に使う。
- リダイレクトで別のホストに移る場合は、たどらずに失敗にする。トークンを別のホストに送らないため。

## Webview

| 守り | 中身 |
| --- | --- |
| CSP | `default-src 'none'`。スクリプトとスタイルは nonce 付きの、拡張機能の中のファイルだけ |
| 外部の読み込み | しない。CDN を使わない |
| 表示 | 課題の題名などは `textContent` で入れ、HTML として解釈させない |
| `localResourceRoots` | `dist/` と `media/` だけ |
| リンク | Webview はタスクの `id` だけを送る。拡張機能が控えから URL を引き、`https://` のときだけ `vscode.env.openExternal` で開く |

## 依存

- 依存は版を固定し、`pnpm-lock.yaml` をコミットする。
- `pnpm-workspace.yaml` の `allowBuilds` で、インストール時のスクリプトを動かす依存を、esbuild など必要なものだけにする。
- gitleaks で、コミットに秘密情報が入っていないかを、すべての PR で確かめる。
- OSV-Scanner(SCA)で依存の脆弱性を、CodeQL(SAST)でコードの脆弱性を確かめる。決まりは [quality.md](quality.md#sca-と-sast)。
