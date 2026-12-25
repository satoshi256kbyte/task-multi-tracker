# Implementation Plan: 案件ごとのトークンと、.vscode の設定(project-tokens)

**Branch**: `007-project-tokens` | **Date**: 2026-12-25 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/007-project-tokens/spec.md`

## Summary

案件の `key` で環境変数を選び(`_<キー>` 付きを先に探す)、控えを案件ごとに分ける。`projects`、`credentials`、`members` を
ワークスペースの設定にも書けるようにし、制限モードでは使わない。ワークスペースの設定が理由で決まった新しい「ホストと環境変数の組」へ
送る前には、モーダルで確かめる。作り方は [docs/](../../docs/README.md) が決めているので、この計画は差分だけを書く。

- 設定の読み分け(ワークスペースにあればそれだけ、なければユーザー、`credentials` は足し合わせ)は `src/config/settings.ts` に置く。
  VS Code に依存させない。信頼の有無は呼び出し側が渡す
- 取得元の控えのキーは、案件の `key` を含めて、設定を読む段階で決める。`ResolvedSource.key` を控えの項目のキーにし、
  取得元の同一性は新しい `sourceId` で持つ。更新、全部取り直し、画面、エラー、コメント、`reviewFailed` は今の `source.key` のまま案件ごとに分かれる
- トークン選びと、確かめが要る組の判定は `src/config/env.ts` と `src/core/destinations.ts` の純粋な関数にする。
  ダイアログと `workspaceState` は `src/extension/` に置き、更新の流れには関数として渡す
- 調べたこと: [research.md](research.md)、型と関数: [data-model.md](data-model.md)、
  設定とダイアログの約束: [contracts/settings-and-confirm.md](contracts/settings-and-confirm.md)、確かめ方: [quickstart.md](quickstart.md)

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26([docs/技術スタック.md](../../docs/技術スタック.md))

**Primary Dependencies**: 実行時の追加依存なし(ダイアログは `vscode.window.showWarningMessage` の `modal`)

**Storage**: `cache.json`(版 4 のまま。項目のキーに `<案件のキー>@` が付くだけ)。確かめ済みの組は `ExtensionContext.workspaceState`(値は持たない)

**Testing**: Vitest(ユニット)、fast-check(トークン選び、設定の読み分け、組の判定)、MSW、ExTester(E2E)。
StrykerJS の範囲は `src/core/**` と `src/adapters/**` のままで、新しい `src/core/destinations.ts` は自動で入る。`src/config/` は範囲外のまま(ユニットとプロパティで確かめる)

**Target Platform**: VS Code 1.100 以上。001 と同じ

**Project Type**: VS Code 拡張機能(既存の1パッケージ)

**Performance Goals**: 001 と同じ。設定の読み分けは同期の計算だけで、通信しない。数値の閾値は設けない

**Constraints**: 読み取りだけ。通信先は取得元のホストだけ。トークンの値を通知、ログ、控え、ダイアログに出さない。
確かめの前にトークンを送らない。制限モードでワークスペースの設定を使わない。画面の文字は `textContent`。
製品のコードにテスト用の分岐を入れない。006(上限の扱い)は main に入った。`refresh.ts` と `refetch.ts` は006の後の形(`RateLimitGate`、`CallMeter`、`fetchComments`)で、
この機能は同じ関数に足す変更を小さくする

**Scale/Scope**: 案件数十、取得元数百。要件 FR-001〜FR-017、シナリオ4つ、受け入れシナリオ23件

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | 値は `src/config/env.ts` だけが読み、ダイアログと通知には環境変数の名前とホストだけを出す。`_<キー>` 付きの名前は元の名前と同じホストにだけ送る。確かめの前に送らない。設定の検査の通知に値を入れない(FR-003、FR-004、FR-012、FR-015) |
| II 読み取り専用 | 合格 | 取得の呼び方は変えない。ダイアログは確かめるだけで、外部への操作を足さない |
| III 更新を押したときだけ | 合格 | ダイアログが出るのは更新と全部取り直しの中だけ。設定の変更と信頼の変更は、案件の一覧を作り直すだけで通信しない(FR-011) |
| IV テスト | 合格 | トークン選び、設定の読み分け、組の判定はユニットとプロパティ。シナリオ4つに E2E を1つ以上([quickstart.md](quickstart.md))。テスト用の分岐なし |
| V 品質ゲート | 合格 | 13の検査をそのまま通す。`pdd-verify` は実装後、PR の前。制限モードの E2E には、信頼を有効にした起動設定が要る(research R-06) |
| VI シンプルさ | 合格 | 依存0、サーバーなし。取り消しの画面は作らない(clarify 2 の Q3)。控えの版は上げない |
| 技術スタックの制約 | 合格 | 変更なし |

設計後の再判定(2026-12-25): 合格。[data-model.md](data-model.md) の保存するものは、控えの項目のキーの接頭辞と、
確かめ済みの組の文字列(ホストと環境変数の名前)だけで、トークンの値も URL のクエリも持たない。違反はないので Complexity Tracking は空。

## Design Feedback

*GATE: Every row must have a design PR before /speckit.tasks, and be merged before this feature's PR is merged.
Write "None" in a row when nothing changes.*

spec.md の Design Feedback(DF-1〜DF-5)は、設計 PR #49 でマージ済み。plan で、docs/ にまだ書いていない点が2つ出た。
製品モデルと constitution は変えない。

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/全体構成.md | 「更新」と `src/config/`、`src/extension/` の表 | 送る前の確かめの置き場所を書く。確かめと `workspaceState` は `src/extension/`、組の判定と環境変数の選び方は `src/core/` と `src/config/` の純粋な関数。`src/config/` はユーザーの設定に加えて、信頼したワークスペースの設定(`workspaceValue`)を読む。拒否した組の通知は、組ごとに1回、取得元の名前をまとめる(FR-012〜FR-014) | #51 | merged |
| docs/品質.md | 「プロパティベーステストで確かめる決まり」 | 次の3つを足す。(1) `_<キー>` 付きが空なら元の名前を使い、探した名前は常にその2つだけ。(2) `credentials` の足し合わせは、同じ `urlPrefix` ならワークスペースの行が勝ち、それ以外は一番長い `urlPrefix` が勝つ。(3) 確かめが要る組の判定は、ユーザーの設定とデフォルトで出る組なら常に不要で、`key` の違いは別の組になる(FR-001、FR-008、FR-012、FR-013) | #51 | merged |
| product-model/ | - | None | - | - |
| constitution | - | None | - | - |

## Project Structure

### Documentation (this feature)

```text
specs/007-project-tokens/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── settings-and-confirm.md
├── checklists/
└── tasks.md             # /speckit.tasks が作る(この計画では作らない)
```

### Source Code (repository root)

001〜005 の構成のまま。変えるところだけ。

```text
src/
├── config/       # settings.ts(Project.key、sourceId、ワークスペースの設定の読み分け、credentials の足し合わせ、key の検査)、
│                 #   env.ts(lookupToken に案件の key を渡し、探す名前を返す)
├── core/         # destinations.ts(新: 組の決め方、確かめが要るかの判定、ダイアログの文、「送らない」の通知の文)、
│                 #   errors.ts(missingToken に2つの名前、declined の種類を足す)
├── storage/      # cache.ts(PROJECTS_KEY の正規表現が `<KEY>@` を許す。版は上げない)
├── extension/    # activate.ts(信頼とワークスペースの設定を渡して読み直す。onDidGrantWorkspaceTrust)、
│                 #   confirm.ts(新: モーダルと workspaceState)、commands.ts(確かめを deps に渡す)、
│                 #   refresh.ts、refetch.ts(トークンのあと、送る前に確かめる。同じ更新では組ごとに1回)
package.json      # 3つの設定を scope window に、capabilities.untrustedWorkspaces を足す
README.md         # 「案件の設定」を直す(FR-016)
test/
├── unit/  property/  e2e/refresh-project-tasks/{refresh-with-a-project-token,confirm-a-new-token-destination}.test.ts
│                     e2e/view-project-tasks/{view-projects-of-a-folder,ignore-projects-of-an-untrusted-folder}.test.ts
```

**Structure Decision**: 新しい層は作らない。確かめの判定は VS Code に依存しない `src/core/` に置き、ダイアログだけを
`src/extension/` に置く。そうすると、判定は Vitest で確かめられ、ダイアログの動きは E2E で確かめられる。
