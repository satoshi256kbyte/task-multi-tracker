# 品質の確かめ方

## テストの層

| 層 | 道具 | 対象 | 外部サービス |
| --- | --- | --- | --- |
| ユニット | Vitest | `core`、`adapters`、`config`、`storage`、`webview` の描画 | MSW で差し替える |
| プロパティベース | fast-check(`@fast-check/vitest`) | `core` の決まり(下の表) | 使わない |
| E2E | ExTester | 製品モデルのシナリオ | 127.0.0.1 の偽の API |
| ミューテーション | StrykerJS | `src/core/` と `src/adapters/` の変換 | 使わない |

スクリプトや文書の中身を読むテストは作らない(constitution の原則 IV)。

### プロパティベーステストで確かめる決まり

| 対象 | 決まり |
| --- | --- |
| 統合(差分) | 結果に `old` と `fetched` の `id` がすべて入り、`fetched` の内容が勝つ |
| 統合(差分) | 同じ `fetched` を2回統合しても、1回と同じ結果になる |
| 統合(全部) | 結果は `fetched` の `id` の集まりと同じになる |
| 統合 | 結果の `id` に重なりがない |
| そろえる処理 | どんな日付の文字列でも、結果は `YYYY-MM-DD` か `null` |
| そろえる処理 | `url` が `https://` で始まらない課題は、タスクにしない |
| 並べ替え | 入力の順番を入れ替えても、結果の順番は同じ |
| 並べ替え | 完了していないタスクは、必ず完了したタスクより前 |
| ガントの位置 | 棒の左端と幅は、0〜100% の中に収まる |
| ページ送り | どんな件数でも、呼び出しはページの上限を超えない |

失敗した例は、fast-check の `seed` と `path` をテストの出力に残す。再現したら、その例をユニットテストとして足す。

### E2E と製品モデルの対応

- `product-model/capabilities/*/scenarios/*.md` の1つのシナリオに、E2E の1つのテストを対応させる。
- テストの名前は、シナリオの id(`refresh-project-tasks/keep-tasks-when-a-service-fails` など)にする。
- 偽の API は、テストの中で `node:http` を 127.0.0.1 で立てる。拡張機能には、環境変数の URL で偽の API を指させる。
- 製品のコードに、テストのための分岐は入れない。

## カバレッジ

`@vitest/coverage-v8` で、ユニットテストの分だけ測る。E2E の分は測らない。

| 範囲 | 行 | 分岐 |
| --- | --- | --- |
| `src/core/` | 95% 以上 | 90% 以上 |
| `src/adapters/`、`src/config/`、`src/storage/` | 85% 以上 | 80% 以上 |
| `src/extension/` | 測らない(E2E で確かめる) | - |

下回ったら、Vitest が終了コード1で終わる。

## ミューテーションテスト

- StrykerJS を Vitest の上で動かし、`typescript-checker` で型の合わない変異を先に捨てる。
- 範囲は `src/core/` と `src/adapters/` の変換の関数。
- しきい値は `high: 90`、`low: 80`、`break: 75`。`break` を下回ったら失敗にする。
- PR では `--incremental` で、変わったところだけ試す。前回の結果は Actions のキャッシュに置く。
- 週に1回、全部を試す。

## 品質ゲート

すべての PR で、GitHub Actions が次を動かす。どれも終了コードで合否を決める。

| 順番 | 検査 | コマンド |
| --- | --- | --- |
| 1 | フォーマット | `pnpm run format:check`(Prettier) |
| 2 | リント | `pnpm run lint`(ESLint) |
| 3 | 型検査 | `pnpm run typecheck`(`tsc --noEmit`) |
| 4 | ユニットとプロパティとカバレッジ | `pnpm run test:coverage` |
| 5 | ミューテーション | `pnpm run test:mutation -- --incremental` |
| 6 | ビルドと `.vsix` | `pnpm run package` |
| 7 | E2E | `pnpm run test:e2e`(Linux では `xvfb-run` の中で) |
| 8 | Markdown | `markdownlint-cli2` |
| 9 | 製品モデル | `pnpm exec pdd-kit lint` |
| 10 | 秘密情報 | gitleaks |
| 11 | ワークフロー | actionlint |
| 12 | SCA | OSV-Scanner(`pnpm-lock.yaml`) |
| 13 | SAST | CodeQL(`javascript-typescript`、`security-extended`) |

## SCA と SAST

| 項目 | SCA(OSV-Scanner) | SAST(CodeQL) |
| --- | --- | --- |
| 対象 | `pnpm-lock.yaml` の依存(開発用も含む) | `src/` の TypeScript |
| いつ | すべての PR、main への push、週に1回 | すべての PR、main への push、週に1回 |
| 失敗にするもの | 見つかった脆弱性すべて | 重大度が `high` 以上の警告 |
| 結果 | SARIF で GitHub の Code scanning に送る | GitHub の Code scanning に出す |

- 週に1回の実行は、コードが変わらなくても新しく公開された脆弱性を見つけるため。
- 直せない脆弱性を見逃すときは、`osv-scanner.toml` の `IgnoredVulns` に、id、理由、見直す日(`ignoreUntil`)を書く。期限のない除外はしない。
- CodeQL の警告を閉じるときは、Code scanning の画面で理由を選び、PR に理由を書く。

## 文書と仕様と実装の整合性

| 確かめること | 道具 | いつ | 自動か |
| --- | --- | --- | --- |
| 製品モデルの形 | `pdd-kit lint` | すべての PR | CI で自動 |
| 製品モデルと実装 | `pdd-verify`(エージェントのスキル) | 機能の実装が終わったとき、PR を出す前 | エージェントが実行 |
| constitution と仕様、計画、タスク | `/speckit.analyze` | `/speckit.tasks` の後、実装の前 | エージェントが実行 |
| 仕様と製品モデル | 仕様の要件に、製品モデルのシナリオの id を書く | `/speckit.specify` のとき | 人のレビュー |
| シナリオと E2E | テストの名前をシナリオの id にそろえる | 実装のとき | `pdd-verify` が読む |
| 基本設計書と実装 | PR のレビュー | すべての PR | 人のレビュー |

- `pdd-verify` はコードを読むだけで、動かさない。結果は「確かめた範囲で一致」と出る。
- 仕様(`specs/`)と製品モデルを、機械で突き合わせる道具はない。だから、仕様の要件から製品モデルのシナリオへ、id でリンクを張る。
- `pdd-verify` の結果が `code-right` のときは、製品モデルを直す PR を先に出す。

### pdd-kit のスキルの置き場所

`pdd-kit install` が対応するエージェントに、Kiro は入っていない(0.40.0 の時点)。
スキルは Markdown なので、`npx pdd-toolkit install --providers codex` で `.agents/skills/` に入れ、
Kiro から読めるかを最初の機能の実装の前に確かめる。読めない場合は、`.kiro/skills/` に写す。

同じ名前の「PDD Kit」に、GitHub Next と Microsoft Research の Proof-Driven Development Kit がある。
こちらは形式検証の道具で、この設計では使わない。
