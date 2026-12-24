# 要件の品質チェックリスト: イナズマ線(lightning-line)

**Purpose**: spec.md と plan.md の要件の品質(明確さ、抜け、食い違い)を確かめる。実装の確認ではない。

**Created**: 2026-12-24

**Feature**: [spec.md](../spec.md)

印は、レビューする人が付ける。「結果」の列に、閉じた要件か設計の PR の行を書いた。

## Completeness

- [ ] CHK001 今日がガントの期間の外のときの端と、n の数え方は書かれているか [FR-006、FR-007]
- [ ] CHK002 期限が期間の始まりより前の点の置き場所は書かれているか [FR-004、Q5]
- [ ] CHK003 サービスの印で隠したタスクの扱いは書かれているか [Edge Cases、Q4]
- [ ] CHK004 ガントに出るタスクが0件と1件のときの線は書かれているか [FR-011、Edge Cases]
- [ ] CHK005 更新で描き直したときの切り替えの状態は書かれているか [FR-009]
- [ ] CHK006 日付が変わったときの今日の扱いは書かれているか [Edge Cases]

## Clarity

- [ ] CHK007 「深く曲がる」は、点の位置(期限の割合 %)で言い換えてあるか [FR-004]
- [ ] CHK008 n の上限を超えたときの表示は1通りに決まっているか [FR-007]
- [ ] CHK009 「今日」の決め方(PC の日付、時刻なし)は1通りか [FR-001]
- [ ] CHK010 切り替えの状態が利用者に分かる出し方は書かれているか [Assumptions]

## Consistency

- [ ] CHK011 spec の Clarifications と Questions と FR の答えは食い違っていないか [Q1〜Q5]
- [ ] CHK012 今日の縦線は常に出す(FR-001)と、隠す範囲(FR-008)は食い違っていないか
- [ ] CHK013 plan の Design Feedback の行は、spec の行と同じ中身か [plan.md]

## Acceptance Criteria Quality

- [ ] CHK014 すべての FR が製品モデルのシナリオ id を引いているか
- [ ] CHK015 SC-001〜SC-005 は数えられる形か

## Scenario / Edge Coverage

- [ ] CHK016 不正な日付、期限なし、PR と MR の扱いは書かれているか [FR-005、FR-010]
- [ ] CHK017 色だけに頼らない要件は書かれているか [FR-007]
- [ ] CHK018 テーマの明暗での読みやすさは書かれているか [Assumptions]

## Non-Functional

- [ ] CHK019 外部通信0回と保存しないことは要件になっているか [FR-009、SC-003]
- [ ] CHK020 HTML として解釈させない決まりは要件になっているか [FR-010]

## Dependencies

- [ ] CHK021 docs/ への変更は、設計の PR 付きの Design Feedback の行になっているか [Design Feedback]

## 結果(2026-12-24)

| 項目 | 結果 |
| --- | --- |
| CHK001〜CHK004、CHK007、CHK009、CHK011〜CHK017、CHK019、CHK020 | 書かれていた。直さない |
| CHK005 | FR-009 に、開いている間は状態を保つと足した |
| CHK006 | Edge Cases に足した |
| CHK008 | FR-007 を「遅れ 9999 日以上」と出す、に直した |
| CHK010、CHK018 | Assumptions に足した |
| CHK021 | 設計の PR #25 の3行がある(proposed) |
