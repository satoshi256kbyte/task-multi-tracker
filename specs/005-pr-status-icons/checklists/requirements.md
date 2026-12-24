# Specification Quality Checklist: サービス・種類のアイコンと PR/MR の状態の札(pr-status-icons)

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

- 仕様は docs/ の決まり(版 4、20 ページ、同じホストなど)を参照し、値は docs/ の側にだけ書く。
- 推奨の答えを採用した質問4件は、spec.md の Clarifications に記録した。

## Review Findings

| 指摘 | 結果 | 理由 |
| --- | --- | --- |
| FR-012/SC-004 エラーと最終更新(SHOULD) | 適用(確定) | 最終更新は進め、取得元のエラー行を1行出すと決めた。docs の「失敗した取得元ごとに1行」と「課題の取得は成功のまま」に合う。利用者が確定した |
| FR-009/011/SC-006 Projects の扱い(SHOULD) | 適用 | docs/外部API.md に合わせ、`items` と同時に読み、別に数えないと書いた |
| FR-015/US3-6 never-refreshed(SHOULD) | 適用 | シナリオを併記し、更新で全部取り直しと書いた |
| 色と大きさの基準(SHOULD) | 適用 | コントラスト比 4.5:1(アイコンは 3:1)を書き、自動と手動の確認を分けた。大きさは「本文より小さく」のまま、細かい値は plan |
| US2-7 下書きでない読めていないもの(BETTER) | 適用 | 札なしと書いた |
| GraphQL の errors(low) | 適用 | FR-012 に失敗として扱い、文面を使わないと書いた |
| アイコンの固定の表(low) | 適用 | FR-002 と FR-017 に書いた |
| トークンの権限(low) | 適用 | FR-014 に読み取りだけと書いた |

Design Feedback: 不要(確定した答えは、マージ済みの設計 PR #34 と合っており、docs の変更は出ない)。

## 品質チェックの再実行(speckit.specify)

- [x] 内容の品質、要件の完全さ、機能の準備は、上の全項目が引き続き満たされる
- [x] [NEEDS CLARIFICATION] は残っていない

## 品質チェックの再実行(確定した Clarifications の反映後)

- [x] 内容の品質、要件の完全さ、機能の準備は、上の全項目が引き続き満たされる
- [x] [NEEDS CLARIFICATION] は残っていない。仮の印(PROVISIONAL)もない
- [x] 「不明」の札、札での絞り込み(OR、サービスの印と AND、数)、札の順の並び、計算中の競合、状態の取得だけの失敗を、
  ユーザーストーリー、エッジケース、FR-005/006/012/015/016/019-021、SC-002/004/005/007/008 に反映した
- [x] 各 FR はシナリオ ID を引いている
