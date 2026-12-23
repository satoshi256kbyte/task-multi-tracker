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
| フォーマットを直す | `corepack pnpm run format` |
| リント | `corepack pnpm run lint` |
| 型検査 | `corepack pnpm run typecheck` |
| ユニットとプロパティベースのテスト | `corepack pnpm run test` |
| カバレッジつきのテスト | `corepack pnpm run test:coverage` |
| ミューテーションテスト | `corepack pnpm run test:mutation` |
| E2E テスト | `corepack pnpm run test:e2e` |
| 製品モデルの検査 | `corepack pnpm exec pdd-kit lint` |
| 製品モデルを画面で見る | `corepack pnpm exec pdd-kit view` |
| ビルド | `corepack pnpm run build` |
| `.vsix` を試しに作る | `corepack pnpm run package`(できるファイルは `task-multi-tracker.vsix`) |
| 試しに作った `.vsix` を入れる | `code --install-extension task-multi-tracker.vsix` |

手元で作った `.vsix` は配らない。配る `.vsix` は、リリースのタグを打ったときに GitHub Actions が作り、Release に残す。

## リリースの手順

1. 配りたいコミットが main に入り、`quality` が成功していることを確かめます。
2. `package.json` の `version` を上げる PR をマージします。
3. main の最新のコミットに、`v<版>` のタグ(例: `v0.1.0`)を打ち、タグを GitHub に送ります。
4. `release` ワークフローが、版と `quality` の成功を確かめ、Release に `task-multi-tracker-<版>.vsix` を添えます。
5. 同じタグの Release は作り直しません。直すときは、版を上げて新しいタグを打ちます。

## 動かして試す

1. 利用者向けの README にある環境変数を設定します。
2. VS Code でこのリポジトリを開き、`F5` を押します。
3. 開いた新しい VS Code で、拡張機能を試します。

## 進め方

1. 機能ごとに、Spec Kit の順番で進めます。
   `/speckit.specify`、`/speckit.clarify`、`/speckit.plan`、`/speckit.checklist`、
   `/speckit.tasks`、`/speckit.analyze`、`/speckit.implement`。
2. 作業ブランチを切り、main への PR で取り込みます。main へ直接 push しません。
3. 製品の振る舞いを変えるときは、先に `product-model/` を変えます(`/pdd-ideate`)。
   Spec Kit の途中で基本設計書を変えるべき内容が出たら、[AGENTS.md](AGENTS.md) の決まりで、機能と別の設計の PR で直します。
4. テストを先に書き、失敗(赤)を確かめてから実装します。
5. 実装が終わったら、`/pdd-verify` で製品モデルと実装を突き合わせます。
6. PR を出す前に、品質ゲートを通します。合否は終了コードで見ます。

## 文書

| 文書 | 中身 |
| --- | --- |
| [product-model/](product-model/README.md) | 製品が何をするか。pdd-kit の形式 |
| [docs/](docs/README.md) | 基本設計書。どう作るか |
| `specs/` | 機能ごとの仕様、計画、タスク。Spec Kit が作る |

品質ゲートの一覧と、文書と実装の整合性の確かめ方は、[docs/品質.md](docs/品質.md) にあります。

## 守ること

- トークンを、コード、ログ、エラーメッセージ、保存した控えに書かない。
- 外部サービスへは、取得だけをする。
- API は、更新ボタンを押したときだけ叩く。
