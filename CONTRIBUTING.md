# 開発者向けガイド

開発の決まりは、[constitution](.specify/memory/constitution.md) にあります。先にそちらを読んでください。
使う人向けの説明は、[README](README.md) にあります。

## 開発の準備

| 道具 | 版 | 入れ方 |
| --- | --- | --- |
| Node.js | 26 | mise で入れ、`.tool-versions` で固定する |
| pnpm | `package.json` の `packageManager` | Corepack で起動する |

```bash
corepack pnpm install
```

## よく使うコマンド

| やりたいこと | コマンド |
| --- | --- |
| 型検査 | `corepack pnpm run typecheck` |
| ビルド | `corepack pnpm run build` |
| `.vsix` を作る | `corepack pnpm run package` |
| 作った `.vsix` を入れる | `code --install-extension <ファイル名>.vsix` |

## 動かして試す

1. 利用者向けの README にある環境変数を設定します。
2. VS Code でこのリポジトリを開き、`F5` を押します。
3. 開いた新しい VS Code で、拡張機能を試します。

## 進め方

1. 機能ごとに、Spec Kit の順番で進めます。
   `/speckit.specify`、`/speckit.clarify`、`/speckit.plan`、`/speckit.checklist`、
   `/speckit.tasks`、`/speckit.analyze`、`/speckit.implement`。
2. 作業ブランチを切り、main への PR で取り込みます。main へ直接 push しません。
3. テストを先に書き、失敗(赤)を確かめてから実装します。
4. PR を出す前に、品質ゲートを通します。合否は終了コードで見ます。

## 品質ゲート

| 検査 | 対象 |
| --- | --- |
| 型検査 | TypeScript |
| リンターとフォーマッター | TypeScript |
| ユニットテスト | 共通のタスクへの変換、控えの差分の統合 |
| E2E テスト | 拡張機能の画面の動き |
| markdownlint-cli2 | Markdown |
| gitleaks | 秘密情報の混入 |
| actionlint | GitHub Actions のワークフロー |
| shellcheck | シェルスクリプト |

検査のツールは、版を固定して入れます。

## 守ること

- トークンを、コード、ログ、エラーメッセージ、保存した控えに書かない。
- 外部サービスへは、取得だけをする。
- API は、更新ボタンを押したときだけ叩く。
