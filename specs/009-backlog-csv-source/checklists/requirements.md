# Specification Quality Checklist: Backlog の CSV の取得元

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-12-25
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

- 文字の形(UTF-8、Shift_JIS)、列の名前、設定の `csv` は、製品の面と docs の決めをそのまま引用している。
- FR-018 は製品モデルのシナリオに結びつかない(テスト資産の決め)。
- Design Feedback の DF-1〜DF-5 は、設計の PR が未提出(状態 proposed)。plan の前に PR 番号が要る。

## Review Findings の扱い

| # | 出どころ | 内容 | 扱い | 理由 |
| --- | --- | --- | --- | --- |
| 1 | evidence-code-review 中 | 別プロジェクトの CSV で課題が全消えする | applied + feedback(DF-2) | Q3、FR-011、US3 AC7・AC8 で、0件置換をデータ行0件に限った |
| 2 | evidence-code-review 中 | Backlog の判定方法 | question + feedback(DF-3) | 利用者の決めが要る。URL の形だけを暫定で FR-015 に書いた |
| 3 | evidence-code-review 中 | 読めない行の定義 | applied + feedback(DF-4) | FR-010 に列ごとの条件を列挙し、空の日付は null にした |
| 4 | evidence-code-review 低 | 重複行を飛ばした数に入れるか | applied(DF-4) | 入れない。FR-009、US3 AC6 |
| 5 | evidence-code-review 低 | 10,000行の数え方 | applied(DF-4) | データ行(1行目を除く)。US3 AC3 に境界を書いた |
| 6 | evidence-code-review 低 | 全部取り直すの結果との対応 | applied | FR-003 に「最後まで取れた」「前回のまま」と続きの位置なしを書いた |
| 7 | evidence-code-review 低 | 形の違いの扱いの不揃い | applied + feedback(DF-5) | 設定の形の違いは案件を出さず、ファイルの中身の違いは前回のまま(FR-013、FR-015、US4 AC1) |
| 8 | security-review 中 | ファイルの種類と読み込みの打ち切り | applied + feedback(DF-5) | 通常のファイルだけ、10 MB で打ち切り(FR-013、US3 AC9・AC10) |
| 9 | security-review 低 | 相対パスの行き先 | applied + question + feedback(DF-5) | 相対パスは中に収め、ユーザー設定の相対は形の違い。絶対と `~/` は利用者に質問 |
| 10 | security-review 低 | `キー` の形の検証 | applied | FR-007、FR-009 に `^{キー}-[0-9]+$` を書いた |
| 11 | security-review 低 | 正規表現と参照の制限 | applied | FR-008 に 10,000 文字と 50 件を書き、テスト対象にした |

declined はない。

## Quality Check の再実行

- 上の項目はすべて確認済み。`[NEEDS CLARIFICATION]` は残していない。
- 未確定の Q2(Backlog の判定)と Q3(ワークスペースの設定の絶対パス)は、暫定の推奨で書き、利用者への質問として返す。
