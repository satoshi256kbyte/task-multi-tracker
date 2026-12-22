# 技術スタック

版は 2026-12-22 に npm と GitHub のリリースで確かめた最新版。`package.json` と `.tool-versions` で固定する。

## 実行と開発

| 分野 | 採用 | 版 | 選んだ理由 |
| --- | --- | --- | --- |
| 言語 | TypeScript | 6.0.3 | 下の「TypeScript の版」を参照 |
| ランタイム | Node.js | 26 | 利用者の主流の版。拡張機能の実行は VS Code 内の Node.js になる |
| パッケージ管理 | pnpm | 12.30.1 | Corepack で起動し、`packageManager` で固定する |
| 動く場所 | VS Code 拡張機能 API | `engines.vscode` は `^1.100.0` | サーバーを置かずに、ログインとトークンの置き場を手元で済ませるため |
| 型定義 | `@types/vscode` | 1.100.0 | `engines.vscode` の下限に合わせる |
| ビルド | esbuild | 0.28.2 | 拡張機能側と Webview 側を、それぞれ1ファイルにまとめる |
| 配り方 | `@vscode/vsce` | 4.1.1 | 公開せず、`.vsix` ファイルを作るだけに使う |
| HTTP | Node.js 標準の `fetch` | - | 依存を足さずに済み、テストで MSW が差し替えられる |

### TypeScript の版

TypeScript の最新版は 7.1.2 だが、typescript-eslint 8.77.0 が対応する TypeScript は 6.1 未満である。
型の情報を使うリントのルール(`no-floating-promises` など)を使うため、6.0.3 にする。
typescript-eslint が 7 に対応したら上げる。

## 品質

| 分野 | 採用 | 版 |
| --- | --- | --- |
| リンター | ESLint、typescript-eslint(`strictTypeChecked`) | 10.17.0、8.77.0 |
| フォーマッター | Prettier、eslint-config-prettier | 3.10.3、10.2.0 |
| ユニットテスト | Vitest | 5.1.2 |
| カバレッジ | `@vitest/coverage-v8` | 5.1.2 |
| プロパティベーステスト | fast-check、`@fast-check/vitest` | 5.0.1、0.6.2 |
| API の差し替え | MSW | 3.0.13 |
| Webview の DOM | jsdom(Vitest の環境) | 31.3.0 |
| E2E テスト | vscode-extension-tester(ExTester) | 8.33.0 |
| ミューテーションテスト | StrykerJS(`@stryker-mutator/core`、`vitest-runner`、`typescript-checker`) | 10.2.0 |
| Markdown | markdownlint-cli2 | 0.25.0 |
| 秘密情報の検査 | gitleaks | 8.30.1 |
| SCA(依存の脆弱性) | OSV-Scanner(`google/osv-scanner-action`) | 2.8.1 |
| SAST(コードの脆弱性) | CodeQL(`github/codeql-action`) | v4 |
| ワークフローの検査 | actionlint | 1.7.12 |
| 製品モデルの検査 | pdd-toolkit(`pdd-kit lint`、`pdd-verify`) | 0.40.0 |
| 仕様の検査 | Spec Kit(`/speckit.analyze`) | 1.4.0 |

### SCA と SAST の道具を選んだ理由

- OSV-Scanner は、`pnpm-lock.yaml` を読み、OSV のデータベースで依存の脆弱性を調べる。手元でも CI でも同じ版で動く。
- CodeQL は、TypeScript のデータの流れを追って、注入などの脆弱性を探す。公開リポジトリでは無料で使える。

### E2E に ExTester を選んだ理由

公式の `@vscode/test-electron` は、拡張機能の中でテストを動かせるが、Webview の中の表示は確かめられない。
ExTester は本物の VS Code を起動し、サイドバー、コマンド、Webview の中まで操作できる。
製品モデルのシナリオは画面の操作で書かれているので、画面まで動かせる ExTester にする。
