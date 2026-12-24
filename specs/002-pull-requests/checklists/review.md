# 要件の品質チェックリスト: プルリクエストとマージリクエスト

**Purpose**: 仕様と計画の書き方の品質を確かめる(実装の確認ではない)

**Created**: 2026-12-24

**Feature**: [spec.md](../spec.md)

## 完全さ

- [ ] CHK001 GitLab で課題は取れ、マージリクエストが失敗したときの扱いは決まっているか [Completeness, Spec §Edge Cases]
- [ ] CHK002 種類の値の範囲と、外れた控えの扱いは決まっているか [Gap, Spec §FR-001、Design Feedback]
- [ ] CHK003 見せる範囲にプルリクエストが0件のときの扱いは決まっているか [Coverage, Spec §FR-010]
- [ ] CHK004 担当者の範囲(レビュー依頼者を含めない)は書かれているか [Assumption, Spec §Clarifications]

## 明確さ

- [ ] CHK005 状態の写し方は、表で取得元によらず1つに決まっているか [Clarity, Spec §FR-005]
- [ ] CHK006 「種類は文字で出す」は、出す文字まで決まっているか [Clarity, Spec §FR-008]
- [ ] CHK007 続きの種類とページ番号の許す値は決まっているか [Clarity, Spec §FR-006]

## 一貫性

- [ ] CHK008 閉じた下書きの扱いは、FR-005 と US1 シナリオ5で食い違わないか [Consistency]
- [ ] CHK009 ガントの案内の数は、FR-010 と SC-002 で同じ数え方か [Consistency]
- [ ] CHK010 プルリクエストの開始日と期限が空という決まりは、Edge Cases と FR-007 で合っているか [Consistency]

## 受け入れ基準と追跡

- [ ] CHK011 各 FR は、製品モデルのシナリオ ID を引いているか [Traceability]
- [ ] CHK012 SC は、数えられる形で書かれているか [Measurability, Spec §SC-001〜008]
- [ ] CHK013 docs/ や product-model/ の変更が必要な内容は、Design Feedback の行になっているか [Traceability]

## 非機能

- [ ] CHK014 外部の文字列の表示と、読み取り専用の決まりは書かれているか [Security, Spec §FR-012]
- [ ] CHK015 文字で種類が分かることは、色に頼らない決まりとして書かれているか [Accessibility, Spec §FR-008]
- [ ] CHK016 取得の呼び出しが増えないことは、測れる形か [Measurability, Spec §SC-004]

## 備考

- CHK001、CHK002 は、今回の見直しで spec.md に足した。CHK002 の docs/ 側は Design Feedback の行(proposed)にした。
- 設計の PR の番号は、人の承認のあとに付ける。
