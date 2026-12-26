# Specification Quality Checklist: 設定の画面(settings-screen)

**Purpose**: Validate specification completeness and quality before proceeding to planning

**Created**: 2026-12-24

**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable
- [x] Success criteria are technology-agnostic (no implementation details)
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [x] Feature meets measurable outcomes defined in Success Criteria
- [x] No implementation details leak into specification

## Notes

- 値の決まり(長さ、文字、URL の形)は docs/データ構造.md の側にだけ書き、spec.md には「読むときと同じ」と書いた。
- Clarifications の5問は、利用者が確定した(設計 PR #49)。仮の印は外した。
- Design Feedback 7行のうち、行1〜6(members の name の重なり、閉じるとき、環境変数の「ある」「ない」の範囲、saveResult、
  形の違う行、保存先の見え方)は、設計 PR #49 でマージ済み(状態は merged)。行7(製品モデルの新しいシナリオ)は、
  まだ足しておらず、設計 PR もないので、proposed のまま。
- 007-project-tokens の実装のあとに実装する前提を、Assumptions に書いた。

## Findings Applied (evidence-code-review、security-review)

| # | 重要度 | 対象 | 扱い | 理由 |
| --- | --- | --- | --- | --- |
| 1 | SHOULD | FR-001、Q1、旧行1 | applied | docs/画面構成.md の `taskMultiTracker.openSettings` と「…」、コマンドパレットに合わせた。旧行1は削除した |
| 2 | SHOULD | FR-005、FR-023、Q3、旧行2 | feedback | `urlPrefix` の重なりは docs の既存の決まりとして引いた。`members` の `name` の重なりだけを行1にした。FR-005 に違いを書いた |
| 3 | SHOULD | FR-019、US1 受け入れ4、旧行3 | feedback | FR-019 と受け入れ4を、閉じたあとに知らせて開き直せる形に直した。product-model の Outcome も行2の対象に足した |
| 4 | SHOULD | FR-004、FR-014、US3 | applied | 編集中の名前は調べず、「保存すると分かります」と出す案にした。docs の `settings` に合い、security-review の範囲の制限とも合う。編集中の名前にも出す案は、利用者が採らないと確定した(#49)。 |
| 5 | SHOULD | Edge Cases(形の違う案件) | applied | FR-025 を足した。生の値を表に出し、形の違う行がある間は保存を断る。行5 |
| 6 | SHOULD | FR-020、US6 | applied | 自分の保存を除く条件と、受け入れ4を足した |
| 7 | SHOULD | FR-022 | feedback | 書けた設定の名前を知らせる形にし、`saveResult` の書けた設定の名前は、docs に入った(行4、#49) |
| 8 | SHOULD | FR-007、FR-010、FR-014 | applied | FR-026 と受け入れ8を足した。表示は docs にないので行6にした |
| 9 | BETTER | 各 FR のシナリオ ID | applied | シナリオのない FR に「シナリオ未定、Design Feedback 行7」と書き、SC-007 に依存を書いた |
| 10 | BETTER | FR-021 | applied | 保存先ごとに、画面を開いている間に1回とした(Clarifications)。受け入れ3を直した |
| 11 | BETTER | キーの欄、FR-003 | applied | 007 の実装のあとに実装する前提にし、キーの欄を常に出すことにした。Edge Cases の例外を消した |
| 12 | medium | FR-007、US4 | applied | 信頼していない、フォルダーなしのときは、フォルダーの設定を読まず、ユーザーの設定を選ぶ。受け入れ6を足した |
| 13 | low | FR-011、FR-025 | applied | 理由の文は場所と違いの種類だけにした。壊れた URL のクエリとユーザー情報は `***` にして出す。`***` の行は形の違いのままなので、保存は断られ、値は書き戻されない |
| 14 | low | FR-014 | applied | 調べてよい範囲を、読み込み済みの名前、デフォルトの3つ、`_<キー>` 付きに限った。範囲外は断る。上限は200件(Clarifications) |
| 15 | low | FR-024 | applied | 画面での保存を、新しい送り先の確認済みの記録に使わないと足した。受け入れ7を足した |

## Quality Check(再実施)

- 実装の詳細: `settings.json` など設定の名前以外の語は増やしていない。検査: markdownlint-cli2 の結果は下記。
- [NEEDS CLARIFICATION] の印は0件。質問は、利用者への質問として返した。
