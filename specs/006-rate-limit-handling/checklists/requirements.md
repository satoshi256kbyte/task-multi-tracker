# Specification Quality Checklist: 呼び出しの上限の扱い(rate-limit-handling)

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

- 製品モデルの変更案(残り 0 の条件)は spec.md の Design Feedback に proposed で記録した。

## Review Findings

2026-12-24 の evidence-code-review と security-review の指摘への対応。

| # | 重要度 | 指摘 | 結果 | 理由 |
| --- | --- | --- | --- | --- |
| 1 | high | 課題・コメント・状態のどこで止まったかで `fetchedAt` などが決まらない | applied + feedback | User Story 2 に呼び出しごとの表を足し、FR-003、FR-004、SC-002 を課題の取得に限った。docs の食い違い(全体構成.md 106行目と139行目、外部API.md)は Design Feedback に足した |
| 2 | high | シナリオ id の引用が内容と合わない | applied | 上限でない 403 は `keep-tasks-when-a-service-fails` を引用。FR-008〜010 と User Story 3 は製品モデルの対象外で docs に従うと明記 |
| 3 | medium | 最後の呼び出しで残り 0 のときの扱い | applied | あとに呼ぶ予定のページが残るときだけ取りきれていないとし、受け入れ4を足した |
| 4 | medium | 全部取り直しで、429 と残り 0 を分けていない | applied + feedback | Edge Cases で分け、受け入れ5(次回は続きから)を足した。全体構成.md の表への追記は Design Feedback |
| 5 | medium | 「残り {x}」の値の定義 | applied | 最後に読めた返事の値、0 以上の整数のときだけ付ける。呼び出し0回の行の例を足した |
| 6 | medium | サービス別の判定が不明 | applied + feedback | FR-002 に 3サービスの表を足し、GitLab の 403 の `Retry-After` は無視と決めた。外部API.md への追記は Design Feedback |
| 7 | low | 止まったときの `review` の値 | applied | 取れた PR/MR は `null`、前回から残るものは前回のまま。表と Edge Cases に書いた |
| 8 | low(security) | 残りのヘッダーの値の検査 | applied | FR-008 に整数のときだけ出すと書き、FR-009 の純粋な処理に含めた。受け入れ3を足した |
| 9 | low(security) | 取得元の名前に URL のクエリが入る恐れ | applied | ホストとパスだけから作り、`***` 置き換えを通すと FR-006、FR-008 に書いた。受け入れ4と SC-005 に `apiKey` の確認を足した |

## 品質チェックの再実行(2026-12-24)

上の「Content Quality」「Requirement Completeness」「Feature Readiness」の全項目を、更新後の spec.md で見直し、すべて満たす。
`[NEEDS CLARIFICATION]` は 0 件。ユーザーへの質問は 0 件。
