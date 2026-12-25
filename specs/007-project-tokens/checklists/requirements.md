# Specification Quality Checklist: 案件ごとのトークンと、.vscode の設定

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

- 設定の置き場所や環境変数の名前など、一部の語は docs/ の決まりをそのまま引用している(設定の名前は製品の面のため)。

## Findings の対応(2026-12-24)

| # | 指摘 | 重要度 | 対応 | 理由 |
| --- | --- | --- | --- | --- |
| 1 | 古い控えの扱いが docs と食い違う | MUST | applied | docs の「消す」に合わせ、Clarification、Edge Cases、FR-005、Assumptions を直した |
| 2 | 空の文字列の扱いが設計にない | MUST | feedback | DF-1 を追加(#49 でマージ済み)。FR-001 と「見つからなかった」の文も直した |
| 3 | 組の環境変数が `tokenEnv` か `_<キー>` 付きか不明 | SHOULD | applied + feedback | 実際に送る名前(`_<キー>` 付き)と決め、US4 の受け入れ 9 と FR-012 に反映。docs 側は DF-3 |
| 4 | 1回の更新での聞く回数 | SHOULD | applied + feedback | 組ごとに1回、答えを更新の間は使う。US4 受け入れ 7、FR-013、FR-014。docs 側は DF-5 |
| 5 | FR-015 にシナリオ ID がない | SHOULD | applied | 結びつくシナリオがないため、既存の振る舞いの再確認と明記し、決めを docs へのリンクで示した |
| 6 | SC-005 が検証できない | SHOULD | applied | 受け入れシナリオ23件のすべてに自動の動作確認、と数えるものを書いた |
| 7 | 足し合わせが製品モデルにない | SHOULD | feedback | DF-4 を追加(docs の内部の決め。#49 でマージ済み)。FR-008 から DF-4 を指す |
| 8 | Design Feedback の表が空 | BETTER | applied | DF-1〜DF-5 を追加した。すべて #49 でマージ済み |
| 9 | `projects` 由来の新しいホストに確かめが働かない | 高 | applied + feedback | FR-012、US4 受け入れ 8、SC-004 を広げた。docs 側は DF-2 |
| 10 | 確かめの文の環境変数名が不明 | 中 | applied + feedback | #3 と同じ。DF-3 |
| 11 | ホスト表示のなりすまし | 低 | applied + feedback | punycode、ポートつき、省略なし、253文字超は送らない。FR-012、US4 受け入れ 9。docs 側は DF-5 |

## 品質チェックの再実行(speckit.specify)

- [x] 実装の詳細を書いていない(設定の名前は製品の面のため引用)
- [x] `[NEEDS CLARIFICATION]` は残っていない
- [x] 各要件は、対応するシナリオ ID を挙げるか、挙げない理由を書いている(FR-015)
- [x] 成功基準は、数えるものが決まっている
- [x] 設計の変更が要る点は、Design Feedback の行は、すべて設計の PR #49 でマージ済み
