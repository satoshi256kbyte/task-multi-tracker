# 要件の質の確認表: 課題の下の枝(pr-branches)

**Purpose**: 要件の書き方(明確さ、漏れ、食い違い)を確かめる。実装の確認ではない

**Created**: 2026-12-24

**Feature**: [spec.md](../spec.md)、[plan.md](../plan.md)

## 明確さ

- [ ] CHK001 「状態(下書き、開いている)」の出し方が、GitHub と GitLab で同じと読めるか [Clarity, FR-012]
- [ ] CHK002 「読んだ順で先の50件」の「順」が、取得元ごとに決まっているか [Clarity, FR-003]
- [ ] CHK003 「見えている課題」「見えているサービス」の意味が FR-014 と FR-015 で同じか [Consistency]

## 漏れ

- [ ] CHK004 すべての FR が製品モデルのシナリオ id を引いているか [Traceability]
- [ ] CHK005 コメントの上限、失敗、取り直しの各場合の利用者への見せ方が決まっているか [Coverage, FR-006, FR-007]
- [ ] CHK006 枝の0件、課題が0件の案件の見え方が書かれているか [Edge Case]
- [ ] CHK007 旧い版の控えを使うときの利用者への案内が決まっているか [Gap, FR-009]

## 食い違い

- [ ] CHK008 002 の FR-010(ガントは課題だけ)との変更点が明記されているか [Conflict]
- [ ] CHK009 docs/ と食い違う点が、すべて Design Feedback の行になっているか [Consistency]
- [ ] CHK010 成功基準が要件とシナリオに対応しているか [Measurability, SC-001〜SC-008]

## 安全

- [ ] CHK011 コメントの文を残さない範囲(控え、画面、ログ、エラーの文)が書かれているか [Security, FR-008]
- [ ] CHK012 外から来る文字列を命令として扱わない要件があるか [Security, FR-016]

## Notes

- 確認の結果は確認者が付ける。CHK007 は docs/ に案内の決まりがなければ Design Feedback の候補。
