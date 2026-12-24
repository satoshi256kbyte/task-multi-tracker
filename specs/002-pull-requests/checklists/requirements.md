# Specification Quality Checklist: プルリクエストとマージリクエスト

**Purpose**: Validate specification completeness and quality before proceeding to planning

**Created**: 2026-12-23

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

- 製品モデルのシナリオ `switch-task-view/list-pull-requests-only` は FR-001 から FR-010、FR-012 で対応する。
- 仕様は docs/ の作り方(API の名前、型)を書かず、リンクで指す。
- `docs/` と `product-model/` は変更していない。

## 指摘の対応(evidence-code-review、security-review)

| 指摘 | 重要度 | 扱い | 理由 |
| --- | --- | --- | --- |
| 閉じた下書きの状態(FR-005、US1) | MEDIUM | applied と feedback | GitHub と GitLab で「開いているときだけ draft」にそろえ、US1 シナリオ5を足した。docs の GitHub の行は設計 PR で直す(feedback)。この方針は質問で確認する |
| Projects の状態の写し方(FR-004、FR-005) | LOW | applied と feedback | FR-005 に写し方の表を足し、2つの取得元が同じ値になるとした。docs への追記は feedback |
| 完了したものの並び(FR-009) | LOW | applied | 「期限がないものと同じく」を外し、docs の並び順を引いた。完了どうしの順は問わないとした(質問で確認) |
| Design Feedback の根拠と PR 番号 | LOW | feedback | 人の承認と設計 PR が要るため、行は proposed のまま。FR-009 に docs のみが根拠と注記した。`hide-a-service` の件数も行に足した |
| 状態など外部文字列の表示(FR-012、FR-005) | 低 | applied と feedback | 対象を外部の文字列すべてに広げ、未知の状態は「不明」とした。docs の追記は feedback |
| 控えの続きの検査(FR-006) | 低 | applied と feedback | 2つの語と 1 から 20 の整数だけを許し、外れたら空から始めるとした。docs の追記は feedback |
| まとめた後の取得元と URL の照合(FR-013) | 低 | applied | タスクは取得元を1つだけ持ち、その条件で URL を照らすと書いた |

## 品質チェックの再実施

- 上の全項目: 通過。`[NEEDS CLARIFICATION]` はなし。
- 未決は、閉じた下書きの規則と、完了どうしの順の2点(質問として返した。仮の値で仕様に書いてある)。
