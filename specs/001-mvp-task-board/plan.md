# Implementation Plan: MVP 課題ボード(mvp-task-board)

**Branch**: `001-mvp-task-board` | **Date**: 2026-12-22 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-mvp-task-board/spec.md`

## Summary

案件ごとに Backlog、GitHub、GitLab の課題をまとめて見る VS Code 拡張機能を、新規に作る。
作り方は [docs/](../../docs/README.md) がすでに決めているので、この計画は docs/ の決まりを実装の順に並べ、
spec の要件と docs/ の間の隙間だけを [research.md](research.md) に記録する。

- 層の分け方、処理の流れ: [docs/全体構成.md](../../docs/全体構成.md)
- 設定、`Task`、控え、統合の決まり: [docs/データ構造.md](../../docs/データ構造.md)
- 画面の部品、`postMessage`: [docs/画面構成.md](../../docs/画面構成.md)
- 各サービスの API の呼び方: [docs/外部API.md](../../docs/外部API.md)
- 守りの作り方: [docs/セキュリティ.md](../../docs/セキュリティ.md)
- 品質ゲート: [docs/品質.md](../../docs/品質.md)

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26([docs/技術スタック.md](../../docs/技術スタック.md))

**Primary Dependencies**: VS Code 拡張機能 API(`engines.vscode ^1.100.0`)、Node.js 標準の `fetch`。実行時の追加依存は
なし。開発用は docs/技術スタック.md の表のとおり

**Storage**: `globalStorageUri` の `cache.json` 1つ(サーバーとデータベースは置かない)

**Testing**: Vitest、fast-check、MSW、jsdom、ExTester、StrykerJS([docs/品質.md](../../docs/品質.md))

**Target Platform**: VS Code 1.100 以上(Linux、macOS、Windows)。`.vsix` で入れる

**Project Type**: VS Code 拡張機能(1つのパッケージ。拡張機能側と Webview 側の2つのビルド)

**Performance Goals**: SC-001 は欠番で、性能目標として扱う。保存した控えからの描画(案件の選択、表示の切り替え)は
通信がなく、1案件 2,000 件×取得元数の規模で体感の遅れがないこと。数値の閾値は MVP では設けない
([research.md](research.md) の R-07)

**Constraints**: 外部通信は更新と全部取り直しのときだけ。取得元ごとに20ページまで。取得元は1つずつ順番に呼ぶ。
トークンと URL を、画面、通知、ログ、控えに出さない

**Scale/Scope**: 一人で使う。案件は数件、案件あたりの取得元は数個〜十数個。MVP は 5 Capability、11 シナリオ

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | 読む場所を `src/config/env.ts` に限り、エラーの文を作る関数を1つにする(FR-014)。`textContent` だけで描く(FR-013) |
| II 読み取り専用 | 合格 | GET と GraphQL の query だけ。mutation を書かない。リンクは `https://` だけ(FR-009、FR-011) |
| III 更新を押したときだけ | 合格 | 通信するのは `refresh` と `refetchAll` の2つだけ。ページ上限は20(FR-004、FR-010、FR-016) |
| IV テスト | 合格 | ユニット、プロパティ、E2E を [quickstart.md](quickstart.md) のシナリオ対応表で割り当てる。製品のコードにテスト用の分岐を入れない |
| V 品質ゲート | 合格 | docs/品質.md の13の検査を最初の変更から CI に置く。`pdd-verify` は実装後、PR の前 |
| VI シンプルさ | 合格 | 実行時の依存0、JSON ファイル1つ、自動更新なし |
| 技術スタックの制約 | 合格 | 言語、ランタイム、パッケージ管理、ビルド、HTTP は表のとおり |

設計後の再判定(2026-12-22): 合格。[data-model.md](data-model.md) と [contracts/](contracts/) で、控えの型にトークンと
URL の項目を持たないこと、Webview から受け取る値が `id` だけであることを確かめた。違反はないので Complexity Tracking は空。

## Design Feedback

*GATE: Every row must have a design PR before /speckit.tasks, and be merged before this feature's PR is merged.
Write "None" in a row when nothing changes.*

設計の PR は #7(行1〜4と行7)だけが出ていて、行5、6、8は未作成、行9〜12(product-model/)は `/pdd-ideate` と人の承認待ちである。行9〜12は別々の話なので、設計の PR も話ごとに分ける。
この状態では `/speckit.tasks` のゲートを満たしていない。

出どころは spec.md の Design Feedback(行1〜4と行8、行12)と、この計画の調査(行5〜7と行9〜11)。いずれも docs/ か product-model/ を
この機能の PR で変えない。設計の PR は main から `design/<中身>` で別に出す
([AGENTS.md](../../AGENTS.md))。

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/ | セキュリティ.md「Webview」のリンク | 開く条件に、URL を解析した `hostname` を小文字で取得元のホストと完全一致させ、ユーザー情報付きとポート違いを拒否することを足す(spec 由来) | #7 | PR open |
| docs/ | セキュリティ.md「通信先」 | 次ページの URL も取得元のホストで `https://` のときだけ使うこと、同じホストでも `https://` 以外へのリダイレクトは失敗にすることを足す(spec 由来) | #7 | PR open |
| docs/ | 画面構成.md「課題の画面」、データ構造.md の `fetchedAt` | 画面の「最終更新」は、見せている範囲の取得元の `fetchedAt` のうち最も古いものと決める(spec 由来) | #7 | PR open |
| docs/ | セキュリティ.md「通信先」(または品質.md) | 設定の検査の通知は、案件名とキーの名前だけで作り、設定の値、URL のクエリ、ユーザー情報を入れない(spec 由来) | #7 | PR open |
| docs/ | 全体構成.md「更新」 | ページの上限で取りきれなかった更新は、その取得元の `fetchedAt` を進めない。進めると、更新順で新しい側から取るため、取れなかった古い側の変更を次回の `since` が飛ばす([research.md](research.md) R-03) | (未作成) | proposed |
| docs/ | 画面構成.md「課題の画面」、全体構成.md | サービスの印の状態は保存せず、パネルを開くたびに全サービスを出すこと。全部取り直すは確認を出さないこと(spec の Clarifications Q2、Q4) | (未作成) | proposed |
| docs/ | データ構造.md「控え」 | 控えは取得元ごとに1つで、同じ取得元を使う複数の案件は内容と `fetchedAt` を共有し、一方の更新が他方の画面に出ること(Clarifications Q5) | #7 | PR open |
| docs/ | 画面構成.md「課題の画面」 | キーボードだけで、案件の選択、更新、表示の切り替え、サービスの印、題名を開く操作ができることを足す(spec 由来) | (未作成) | proposed |
| product-model/ | capabilities/refresh-project-tasks | 取得の上限に届いて取りきれなかったとき、429(呼び出しの上限)のときのシナリオがない。更新の失敗の扱いという1つの話。製品の振る舞いなので `/pdd-ideate` で案を作り、人が承認してから設計の PR にする | (未作成) | proposed |
| product-model/ | capabilities/refetch-all-tasks | 全部取り直しで一部の取得元が失敗した、または取りきれなかったときのシナリオがない。課題を消さず、もう一度押すよう伝える話。`/pdd-ideate` で案を作り、承認後に設計の PR にする | (未作成) | proposed |
| product-model/ | capabilities/view-project-tasks | 案件に取得元が0件のときの振る舞いのシナリオがない(今は spec FR-023 と docs/ だけが根拠)。`/pdd-ideate` で案を作り、承認後に設計の PR にする | (未作成) | proposed |
| product-model/ | capabilities/view-project-tasks(または新しい Capability) | キーボードだけで操作できることのシナリオがない(FR-022 が引く id がない)。`/pdd-ideate` で案を作り、承認後に設計の PR にする。行8の docs/ の設計PRと同じ話なので、承認後に1つの設計の PR にまとめてよいか人が決める | (未作成) | proposed |

## Project Structure

### Documentation (this feature)

```text
specs/001-mvp-task-board/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── commands.md
│   ├── cache-file.md
│   └── webview-messages.md
├── checklists/
└── tasks.md             # /speckit.tasks が作る(この計画では作らない)
```

### Source Code (repository root)

[docs/全体構成.md](../../docs/全体構成.md#モジュール)のモジュールの表に従う。

```text
package.json  tsconfig.json  eslint.config.js  .prettierrc  vitest.config.ts  stryker.config.json
.tool-versions  pnpm-workspace.yaml  osv-scanner.toml
src/
├── core/         # Task、merge、sort、ガント位置、messages.ts、エラーの文(VS Code 非依存)
├── adapters/     # backlog.ts github.ts github-projects.ts gitlab.ts、共通の http.ts(リダイレクトと上限)
├── config/       # env.ts(process.env を読む唯一の場所)、settings の読み取りと検査
├── storage/      # cache.json の読み書き(一時ファイルに書いて名前を変える)
├── extension/    # activate、TreeView、パネル、コマンド、ステータスバー、更新の直列化
└── webview/      # 描画(textContent)、ガント、一覧、サービスの印
test/
├── unit/  property/  e2e/(シナリオの id と同名)  fake-api/(127.0.0.1 の node:http)
.github/workflows/  # 品質ゲート、週1回の SCA と SAST
```

**Structure Decision**: 1つのパッケージ。依存の向きは `extension` から他へだけ。`core` は何にも依存しない。

## Complexity Tracking

違反なし。
