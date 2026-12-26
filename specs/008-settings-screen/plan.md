# Implementation Plan: 設定の画面(settings-screen)

**Branch**: `008-settings-screen` | **Date**: 2026-12-25 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/008-settings-screen/spec.md`

## Summary

設定の画面(WebviewPanel、1つだけ)を足す。案件、トークンの割り当て、担当者の対応表を3つのタブの表で直し、
ユーザーの設定か、信頼したフォルダーの設定へ、`WorkspaceConfiguration.update` で3つとも書く。トークンの値は扱わず、
環境変数の名前ごとに「ある」「ない」だけを画面へ渡す。作り方は [docs/](../../docs/README.md) が決めているので、
この計画は差分だけを書く。

- 設定の検査は `src/config/settings-draft.ts` に1か所だけ置く。読むときと同じ部品(URL の形、credentials の1行、
  案件の名前とキー)を使い、保存の検査と読む処理がずれないようにする。保存だけ厳しい点は `members` の `name` の重なりだけ
- 保存、保存先の切り替え、外での変更、環境変数の調べ方は、`vscode` を import しない `SettingsController`
  (`src/extension/settings-controller.ts`)に集める。VS Code とのつなぎは `settings-panel.ts` だけで、ユニットで確かめられる
- 画面は別の入口(`src/webview/settings.ts` → `dist/settings.js`、`webview/settings.html`)にする。課題の画面と
  同じ CSP、送り元の確認、`textContent` の決まりを使う
- 画面側では検査しない。拡張機能の検査(FR-010)の結果を項目の横に出すだけにして、検査を2か所に持たない(FR-012)
- 調べたこと: [research.md](research.md)、型と関数: [data-model.md](data-model.md)、
  画面とメッセージの約束: [contracts/settings-ui.md](contracts/settings-ui.md)、確かめ方: [quickstart.md](quickstart.md)

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26([docs/技術スタック.md](../../docs/技術スタック.md))

**Primary Dependencies**: 実行時の追加依存なし。画面は素の DOM(フレームワークを入れない。課題の画面と同じ)

**Storage**: 設定(`taskMultiTracker.projects`、`credentials`、`members`)だけ。控え(`cache.json`)は読み書きしない。
画面を開いている間の下書きはメモリだけ(閉じたら、次に開くとき1回だけ使う)

**Testing**: Vitest(ユニット、jsdom の描画、`SettingsController`)、fast-check(保存の検査)、MSW(通信しないことの確認)、
ExTester(E2E)。StrykerJS の範囲は変えない(`src/core/` と `src/adapters/`)。`src/config/` はカバレッジ 85% / 80% の対象

**Target Platform**: VS Code 1.100 以上。001 と同じ

**Project Type**: VS Code 拡張機能(既存の1パッケージ)

**Performance Goals**: 数値の閾値は設けない。画面を開く、切り替える、保存するときの通信は0回(FR-018)

**Constraints**: 外部サービスへ通信しない。トークンの値は、画面、メッセージ、ログ、エラー文、設定のどこにも出さない(FR-013)。
画面から届く値は信用しない(FR-012)。製品のコードにテスト用の分岐を入れない。007-project-tokens は main に入っている
(`src/config/settings.ts` のワークスペースの設定を読む処理と `key` の検査、`mergeCredentials`、`src/core/destinations.ts` と
`src/extension/confirm.ts` の新しい送り先の確認、`package.json` の `scope: window` と `restrictedConfigurations`)。
この機能はそれらを入れ直さず、使う(詳細は [research.md](research.md) R-07)

**Scale/Scope**: 案件、取得元、割り当て、対応表は、画面で扱える程度(数十行)。要件 FR-001〜FR-028、シナリオ8つ

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | 調べるのは「値が空でないか」(真偽値)だけで、値は変数に持たず、メッセージにもログにも入れない。調べてよい名前を、読み込んだ設定の名前に限る(FR-013、FR-014)。理由の文は、項目の場所と違いの種類の固定の表だけで作る(FR-011)。画面は `textContent` と `value` だけ(FR-015) |
| II 読み取り専用 | 合格 | 外部サービスへ何も送らない。書くのは利用者自身の設定だけで、課題の作成、更新、削除はない。`check:read-only` の規則に当たる書き込みの呼び出しは足さない |
| III 更新を押したときだけ | 合格 | 開く、切り替える、保存するで通信しない。保存したあとは案件の一覧を作り直すだけ(FR-017、FR-018) |
| IV テスト | 合格(注あり) | 検査と下書きの変換はユニットとプロパティ、画面の動きは jsdom と E2E。製品モデルのシナリオ8つ(`edit-settings/`)に E2E を1つずつ。名前はシナリオの id にそろえる(SC-007)。シナリオにない動き(初めての保存の知らせ、横断の決まり)はユニットと jsdom で確かめる。テスト用の分岐なし、文書を読むテストなし |
| V 品質ゲート | 合格 | 13の検査をそのまま通す。E2E の画面は、`.vsix` を入れた本物の VS Code。`pdd-verify` は実装後、PR の前 |
| VI シンプルさ | 合格 | 依存0、サーバーなし。画面側の検査、複数画面、元に戻す機能、保存の履歴は作らない(YAGNI) |
| 技術スタックの制約 | 合格 | 変更なし |

設計後の再判定(2026-12-25): 合格。[data-model.md](data-model.md) に、トークンの値を持つ項目はない。下書きは URL を含むので
メモリだけに置き、ログに出さず、控えにも設定にも入れない([research.md](research.md) R-05)。
新しいメッセージの種類は `draft` の1つだけで、Design Feedback 行2に書いた。違反はないので Complexity Tracking は空。

## Design Feedback

*GATE: Every row must have a design PR before /speckit.tasks, and be merged before this feature's PR is merged.
Write "None" in a row when nothing changes.*

spec.md の行1〜7は、設計 PR #49 と #54 でマージ済み(ここには再掲しない)。plan で出た docs/ の行は、設計 PR #51 でマージ済み。
製品モデルのシナリオの行(行1)も、設計 PR #54 でマージ済み。この機能の設計の行は、すべてマージ済みである。

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| product-model/ | `capabilities/edit-settings/scenarios/` | spec.md の行7と同じ。シナリオ4つ(`open-the-settings-screen`、`edit-members-in-settings`、`reload-settings-changed-outside`、`switch-the-save-target`)が足され、`assign-a-token-in-settings` の Outcome は「保存または読み込みのあとに出る」に合わせてある。FR-015、FR-016、FR-027、FR-028 は横断の決まりなので、一番近いシナリオに載せた(spec.md) | #54 | merged |
| docs/ | 画面構成.md「設定の画面」の Webview とのやり取り、セキュリティ.md「設定の画面」 | (a) Webview から拡張機能へ `draft`(保存先と、保存前の下書き)を足す。WebviewPanel は閉じるのを止められないので、閉じたあとに「開き直す」で下書きを戻すには(FR-019)、拡張機能が編集のたびに下書きをメモリで受け取る必要がある。確かめること: 保存先は `load` と同じ、形と大きさの上限を超えたら捨てる、メモリだけに置き、ログと控えと設定に入れない。(b) `settings` に、ユーザーの設定にある案件、対応表、トークンの割り当ての有無(FR-026 の1行のため)、環境変数の「ある」「ない」、名前が200件を超えて調べなかった印、設定の形が配列でなかった印を足す。(c) `saveResult` の理由を、項目の場所と違いの種類(固定の表の id)にする。文は Webview が固定の表から作り、値を入れない(FR-011) | #51 | merged |
| docs/ | 全体構成.md「モジュール」の下の、ビルドの2つの文 | ビルドは3つ(拡張機能側の `dist/extension.js`、課題の画面の `dist/webview.js`、設定の画面の `dist/settings.js`)にする。設定の画面は別の入口と別の HTML にするため([research.md](research.md) R-01) | #51 | merged |
| docs/ | 品質.md「プロパティベーステストで確かめる決まり」 | 保存の検査の決まりを足す。(1) 保存の検査を通る設定は、読んだときにすべて使われる(行が消えない)。(2) 読んだときに行が消えない設定は、`members` の `name` の重なりを除いて、保存の検査を通る。(3) 理由の文と `saveResult` に、入力の値が入らない。(4) 下書きから設定の値への変換は、入力の順番を保つ(FR-003、FR-010) | #51 | merged |
| docs/ | 画面構成.md「設定の画面」、セキュリティ.md「設定の画面」 | (a) キーボードだけで操作できることと、入力欄の読み上げの名前、理由との結び付け、タブの `role=tab` を書く(FR-027)。(b) 画面から受け取る値の大きさの上限(各表1,000行、1行の取得元と表記1,000個、文字列4,096文字。R-06)を書く(FR-028) | #51 | merged |
| constitution | - | None | - | - |

## Project Structure

### Documentation (this feature)

```text
specs/008-settings-screen/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── settings-ui.md
├── checklists/
└── tasks.md             # /speckit.tasks が作る(この計画では作らない)
```

### Source Code (repository root)

001〜005 の構成のまま。足すところだけ。

```text
src/
├── core/         # settings-messages.ts(新: 設定の画面のメッセージの型と受け取りの検査。Webview も使う)、
│                 #   token-names.ts(新: 割り当てと案件のキーから、調べてよい環境変数の名前を作る。純粋関数)
├── config/       # settings-draft.ts(新: 下書きの検査、設定の値への変換、設定の値から下書きへの変換。
│                 #   settings.ts の URL と credentials の検査を export して使う)、env.ts(値があるかの関数を足す。
│                 #   process.env を読む唯一の場所のまま)
├── extension/    # settings-controller.ts(新: vscode に依存しない。読み込み、保存、外での変更、下書き、通知)、
│                 #   settings-panel.ts(新: WebviewPanel とコマンド)、activate.ts(コマンドの登録、保存後の作り直し)
└── webview/      # settings.ts(新: 3つのタブの表、帯、項目の横の理由)、settings-render.ts(新: 描画。jsdom で確かめる)
webview/          # settings.html(新: CSP、スタイル)
package.json      # コマンド taskMultiTracker.openSettings、view/title のメニュー、build:webview に settings を足す
test/
├── unit/  settings-draft.test.ts  settings-controller.test.ts  settings-messages.test.ts  token-names.test.ts
│          webview-settings-render.test.ts
├── property/  settings-draft.property.test.ts
└── e2e/edit-settings/{add-a-project-in-settings,assign-a-token-in-settings,refuse-invalid-settings,
        save-settings-to-the-folder,open-the-settings-screen,switch-the-save-target,edit-members-in-settings,
    reload-settings-changed-outside}.test.ts   settings.json と fake-api は既存を使う(設定の回は別の回にする)
```

**Structure Decision**: 1つのパッケージのまま。新しい実行時の依存は足さない。`core` には Webview と拡張機能が両方使う
メッセージの型と、純粋な名前の関数だけを置く。VS Code に触る部分は `settings-panel.ts` に閉じ込め、残りは
`SettingsController` に ports(設定の読み書き、環境変数、信頼とフォルダーの有無、通知)を渡してユニットで確かめる。

## Complexity Tracking

違反なし。
