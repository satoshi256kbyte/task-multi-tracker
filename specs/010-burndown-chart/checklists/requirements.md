# Specification Quality Checklist: バーンダウンチャート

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

- FR-009 は製品の振る舞いではなく、シナリオ id を引用しない(人の承認待ち)。
- シナリオ id `switch-task-view/see-burndown-chart` は、Design Feedback の1行目がマージされるまで docs にない。

## Findings Disposition

| # | 出どころ | 重大度 | 扱い | 理由 |
| --- | --- | --- | --- | --- |
| 1 | evidence-code-review | high | applied | 存在しない id を `refresh-changed-tasks` と `refetch-every-task` に直した。結果の記述の変更は Design Feedback に足した |
| 2 | evidence-code-review | medium | applied + question | 期間の端を明記した。片方だけの課題は、その片方で端に入れる。端が取れないときは出さない。期限だけの補いは Questions に出した |
| 3 | evidence-code-review | medium | applied | 総件数を見えている課題の全数と定義し、理想の線の始点を最初の日の残りにした。SC-003 と Edge Cases をそろえた |
| 4 | evidence-code-review | medium | applied + feedback | 戻る先を、今の既定であるガントチャートにした。docs に記述がないため、Design Feedback の1行目の対象にした |
| 5 | evidence-code-review | medium | applied | FR-005 を「期間の最後の日と今日の早い方まで」に直し、まだ始まらない期間の扱いを足した |
| 6 | evidence-code-review | low | applied | SC-001 を完了日が取れた課題に限り、みなした分は注記で確かめるとした。SC-004 の失敗の扱いを控えの決まりに合わせた |
| 7 | evidence-code-review | low | feedback | 取得側の2つの docs の結果に完了日を足す行を Design Feedback に足した |
| 8 | security-review | medium | applied + feedback | 期間 3,660日の上限と点の数の上限を FR-003、FR-011 に足した。docs/セキュリティ.md の変更は Design Feedback に足した |
| 9 | security-review | medium | applied + feedback | FR-006 に日付の形の検査を、FR-011 に文字だけで描く決まりを足した。docs の変更は Design Feedback の行にまとめた |
| 10 | security-review | low | applied | FR-006 に、完了日は取得の応答の項目だけから取り、追加の呼び出しは通信先の決まりに従うと明記した |

## Quality Check (rerun)

- 全項目 pass。`[NEEDS CLARIFICATION]` はなし。Questions の1件は既定を決めたうえでの確認である。
- FR-009 と FR-011 はシナリオ id を引用しない(製品の振る舞いでない、人の承認待ち)。
