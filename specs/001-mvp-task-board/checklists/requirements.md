# Specification Quality Checklist: MVP 課題ボード

**Purpose**: Validate specification completeness and quality before proceeding to planning

**Created**: 2026-12-22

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

- 製品モデルの14シナリオは FR-001 から FR-009、FR-015 から FR-017、FR-019、FR-023 で対応する。FR-010 から FR-020 は、業務ルール、
  限定事項、constitution、docs/ の決まりを引く。
- `docs/` と `product-model/` は変更していない。

## Findings の扱い

| 出どころ | 重大度 | 扱い | 理由 |
| --- | --- | --- | --- |
| evidence-code-review 1 | high | applied、feedback、question | FR-017 を足し、取れなかったことを理由に消さないことを決めた。取りきれなかった取得元を残すか置き換えるかは docs/ に決まりがないので、Design Feedback に1行と質問を足した |
| evidence-code-review 2 | medium | applied | FR-001、US1、Edge Cases を docs/画面構成.md の並び順へのリンクにした |
| evidence-code-review 3 | medium | applied | 「取得元0」の Edge Case を、設定が不正な案件は出さず通知する挙動に直した |
| evidence-code-review 4 | medium | applied | docs/ で足りる3行を Design Feedback から外した。Assumptions と表を一致させた |
| evidence-code-review 5 | medium | applied | FR-015(失敗の種類)、FR-016(取りきれない更新)を足し、FR-005 の範囲を明記した |
| evidence-code-review 6 | low | applied | https でない課題は、タスクにしない決まりに書き直した |
| evidence-code-review 7 | low | applied | FR-011、012、013 に限定事項と実在のシナリオ id を引いた。FR-002 に「他のサービスを足せる」を足した |
| evidence-code-review 8 | low | applied | SC-001 を外し、plan の性能目標とした(欠番) |
| security-review 1 | 中 | applied | FR-009 に id だけ受ける、控えから引く、ホスト確認を足し、SC-008 を足した |
| security-review 2 | 中 | applied | FR-018 と SC-007 を足した |
| security-review 3 | 低 | applied | FR-014 と SC-006 の対象にログ、保存した内容、例外の文を足した |

## 第2回の指摘の扱い

| 出どころ | 重大度 | 扱い | 理由 |
| --- | --- | --- | --- |
| evidence-code-review 1 | MUST | applied | Design Feedback の取りきれない取得元の行を削除し、Assumptions を直した。FR-017 から docs/全体構成.md へのリンクで足りる |
| evidence-code-review 2 | MUST | applied | FR-019 と US1 の受け入れシナリオ4、US3 の受け入れシナリオ2を足し、シナリオ数を11に直した(SC-005) |
| evidence-code-review 3 | SHOULD | applied | FR-018 を「設定の取得元の URL のホストだけ」に直した |
| evidence-code-review 4 | SHOULD | applied、feedback | docs/画面構成.md に合わせ、FR-004 に更新の範囲を書いた。最終更新の意味は docs/ に無いので Design Feedback に proposed の行を足した |
| evidence-code-review 5 | SHOULD | applied、feedback | ホストの条件は docs/ に無いので Design Feedback に proposed の行を足した。FR-009 には残した |
| evidence-code-review 6 | SHOULD | applied | FR-002 を、サービスの印で他のサービスを表示に足す操作に直した。取得元は足さない(FR-012) |
| evidence-code-review 7 | BETTER | applied | 更新の二重実行の拒否と、続きの途中の更新を FR-004、FR-017、US3 の受け入れシナリオ3に足した |
| security-review 1 | medium | applied | FR-020 と SC-009 を足した。docs/ に既にあるので変更は不要 |
| security-review 2 | medium | applied、feedback | FR-018 と SC-007 に次ページの URL と https 以外へのリダイレクトを足した。docs/ に無いので Design Feedback に proposed の行を足した |
| security-review 3 | low | applied、feedback | FR-014 と SC-010 に設定の検査の通知を足した。docs/ への明記は Design Feedback に proposed の行で挙げた |
| security-review 4 | low | applied | FR-009 と SC-008 に hostname の完全一致、`@` 付きとポート違いの拒否を足した |

## 品質チェックの再実行

上の項目は、spec.md を直したあとに再確認した。すべて合格で、[NEEDS CLARIFICATION] は残っていない。
未決は、Design Feedback の docs/ の4行(proposed)で、設計の PR は未作成である。tasks の前に設計の PR が要る。
