# Specification Quality Checklist: 課題の下の枝(pr-branches)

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

- 外部 API の呼び方と上限は docs/ の決まりを指す。仕様には書き写していない。

## Findings Resolution (evidence-code-review / security-review)

| 指摘 | 重要度 | 扱い | 理由 |
| --- | --- | --- | --- |
| 取り直しの各回のコメントの読み方 | SHOULD | applied(一部 feedback) | FR-005 に各回の読み方と失敗時を書き、`refetch-all-tasks` の2シナリオを引用した。1回目の失敗で空に戻さない点は docs と食い違うため、Design Feedback に proposed で載せた |
| 隠れた課題のプルリクエストと n | SHOULD | applied | FR-015 で n を、見えているサービスで枝にならないものと定義した |
| `commentRefs` の50件の上限 | SHOULD | applied | FR-003 に50件と、読んだ順で先を残す捨て方を書いた(docs/データ構造.md と同じ) |
| FR-010 を Backlog に限る | SHOULD | applied | FR-010 に Backlog の課題の `id` だけと明記した |
| 上限に届いたときの案内 | SHOULD | applied(一部 feedback) | FR-006 に取得元ごとに1行、文言の要点、エラー欄と別と書いた。出す場所は docs/画面構成.md にないため Design Feedback に proposed で載せた |
| SC-001 と色の確かめ方 | BETTER | applied | SC-001 を、字下げ、「PR」か「MR」、棒なしに絞り、色の仮定を外した |
| `commentRefs` の合計の上限(security) | 低 | applied | FR-003 の50件で対応した |
| 参照は書いた人の申告(security) | 低 | applied | Assumptions に申告であると書いた。取得元で絞る案は製品モデルを変えるため declined |
| コメント取得の通信の守り(security) | 低 | applied | FR-008 に3つの守りを足し、SC-007 に確認を入れた |
