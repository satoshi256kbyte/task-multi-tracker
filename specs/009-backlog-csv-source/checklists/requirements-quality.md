# Requirements Quality Checklist: Backlog の CSV の取得元

**Purpose**: 要件の書き方(完全さ、明確さ、一貫性、測れること、場合の網羅)を確かめる
**Created**: 2026-12-25
**Feature**: [spec.md](../spec.md)、[plan.md](../plan.md)

## Requirement Completeness

- [x] CHK001 読めないときの場合(ファイルなし、列不足、10 MB 超、10,001 行、種類違い、全行別プロジェクト)は、すべて FR-011 に並んでいるか [Completeness, Spec §FR-011]
- [x] CHK002 0バイトや BOM だけのファイルの扱いは書かれているか [Gap → Edge Cases に追記]
- [x] CHK003 どちらの文字の形でも読めないファイルの扱いは書かれているか [Gap → Edge Cases に追記]
- [x] CHK004 絶対パスの OS ごとの違いは書かれているか [Gap → Assumptions に追記]
- [x] CHK005 設定の形の違いと、ファイルの形の違いで、案件を出すか出さないかの区別は書かれているか [Spec §FR-015]

## Requirement Clarity

- [x] CHK006 「10,000 行」の数え方(1行目を除く、引用符の中の改行)は定義されているか [Clarity, Spec §Edge Cases、US3 AC3]
- [x] CHK007 飛ばす行の条件は列ごとに列挙されているか [Clarity, Spec §FR-010]
- [x] CHK008 重複行を飛ばした数に数えるかは明確か [Clarity, Spec §FR-009]
- [x] CHK009 「読めない」「形が違う」の通知の文面に含める項目と含めない項目は明確か [Clarity, Spec §FR-012]

## Requirement Consistency

- [x] CHK010 FR-009 と FR-010 の「キーの形に合わない行」の扱いは食い違っていないか [Consistency]
- [x] CHK011 FR-002(環境変数の通知なし)と FR-015(`credentials` を見ない)は整合しているか [Consistency]
- [x] CHK012 FR-003 の「前回のまま」と 006 の全部取り直しの結果の区分は整合しているか [Consistency, Spec §FR-003]
- [x] CHK013 SC-005 の「31件」は US1〜US4 の受け入れシナリオの数(6+6+11+8)と一致しているか [Consistency]

## Acceptance Criteria Quality

- [x] CHK014 各 FR は製品モデルのシナリオ ID を引いているか。引かない FR-018 は理由を書いているか [Traceability, Spec §FR-018]
- [x] CHK015 SC-001〜SC-006 は、数えられる形(0回、0件、31件)で書かれているか [Measurability]

## Non-Functional Requirements

- [x] CHK016 秘密(ファイルの中身、場所、トークン)を出さない要件は、通知、ログ、控えのすべてに書かれているか [Spec §FR-012、SC-004]
- [x] CHK017 性能の数値の閾値がないことは、意図として書かれているか [Plan §Performance Goals]
- [x] CHK018 画面への出力(HTML として解釈しない)の要件はあるか [Spec §FR-017]

## Dependencies & Assumptions

- [x] CHK019 設計の変更が要る点は、Design Feedback の行になっているか(DF-1〜DF-5 は PR #56) [Traceability]
- [x] CHK020 plan で足した2行(`csv-parse` の依存、エラーの種類)は Design Feedback の行になっているか [Plan §Design Feedback。設計 PR は未作成]

## Notes

- 完了(`[x]`)は、この回に要件の書き方を確かめた結果。実装の完了ではない。
- 未解決は0件。CHK020 の2行は、設計 PR が要る行として返した。
