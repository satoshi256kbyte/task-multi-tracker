# Requirements Quality Checklist: バーンダウンチャート(chart)

**Purpose**: 要件の書き方の質を確かめる(実装の確認ではない)
**Feature**: [spec.md](../spec.md)、[plan.md](../plan.md)

各項目は、見直しの結果(対応)を右に書く。チェックは見直す人が付ける。

## Requirement Completeness

- [ ] CHK001 期間の端が取れない各場合(開始日なし、期限なし、両方なし)の扱いが書かれているか [Spec §FR-003] → 書かれている
- [ ] CHK002 開始日が期限より後になる場合の扱いが書かれているか [Gap] → Edge Cases に足した(research R-05 と同じ)
- [ ] CHK003 読み上げ向けの手がかりが定められているか [Gap, Spec §FR-010] → FR-010 と contracts に足した
- [ ] CHK004 完了日が取れない取得元(Backlog)の扱いが書かれているか [Spec §FR-007、Assumptions] → 書かれている

## Requirement Clarity

- [ ] CHK005 「今日」の基準が決まっているか [Clarity, Assumptions] → 利用者の地域の日付。docs/画面構成.md も同じ
- [ ] CHK006 「残り」の数え方が式で決まっているか [Spec §FR-004] → 書かれている
- [ ] CHK007 期間の上限が数で決まっているか [Spec §FR-003] → 3,660日

## Requirement Consistency

- [ ] CHK008 spec の Design Feedback の状態が #60 の状態と合っているか [Consistency] → merged に直した
- [ ] CHK009 plan と docs/画面構成.md の、点を送るか数え直すかの食い違いが記録されているか [Conflict] → plan の Design Feedback 2行目
- [ ] CHK010 理想の線の「最初の日は残りと同じ」が1日だけの期間と両立するか [Conflict, docs/品質.md] → plan の Design Feedback 3行目
- [ ] CHK011 パネルを開き直したときの見せ方(docs はガント)が、実装の現状(一覧)と食い違うか [Conflict] → docs が正。実装で docs に合わせる(spec User Story 2)

## Acceptance Criteria Quality

- [ ] CHK012 各 FR がシナリオ id を引くか、引かない理由を書いているか [Traceability] → FR-009、FR-011 に理由あり
- [ ] CHK013 成功基準が数で測れるか [Measurability, Spec §SC-001〜007] → 測れる

## Edge Case Coverage

- [ ] CHK014 課題0件、期間1日、期間が今日より後、期間が過去の各場合が書かれているか [Spec Edge Cases] → 書かれている
- [ ] CHK015 完了日が期間の前と後の場合が書かれているか [Spec Edge Cases] → 書かれている

## Non-Functional

- [ ] CHK016 外から来る文字の描き方と、日付の形の検査が書かれているか [Spec §FR-006、FR-011] → 書かれている
- [ ] CHK017 追加の通信をしない決まりが書かれているか [Spec §FR-006、FR-008] → 書かれている
