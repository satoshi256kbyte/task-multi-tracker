# 要件の品質 Checklist: 案件ごとのトークンと、.vscode の設定

**Purpose**: 要件の書き方の品質(抜け、曖昧さ、食い違い、測れるか)を確かめる
**Created**: 2026-12-25
**Feature**: [spec.md](../spec.md)

**Note**: この一覧は `/speckit.checklist` が作った。深さは標準、読む人は PR のレビュアー。重点は、トークンの安全と、設定の読み分け。
**Review Ownership**: 要件の品質を確かめた人が `[x]` を付ける。実装の完了ではない。

## 要件の抜け(Completeness)

- [x] CHK001 `key` の形と重複の要件があるか。[Spec §FR-017、Edge Cases](../spec.md)(FR-017 を足して閉じた)
- [x] CHK002 設定の値を使わない通知の要件があるか。[Spec §FR-015]
- [x] CHK003 古い控えの項目の扱いが書かれているか。[Spec §FR-005]
- [x] CHK004 取り消しの手段を作らないことが、範囲の外として書かれているか。[Spec Clarifications、Assumptions]
- [x] CHK005 利用者向けの説明(README)の要件があるか。[Spec §FR-016]

## 明確さ(Clarity)

- [x] CHK006 「新しい組」の決め方(ホストと実際の環境変数の名前)が一つに定まっているか。[Spec §FR-012、§FR-013]
- [x] CHK007 ダイアログに出すホストの形(punycode、ポート、253文字)が測れる言い方か。[Spec §FR-012]
- [x] CHK008 「ある」と「ない」の見分け方(空の配列はある)が書かれているか。[Spec Edge Cases、§FR-007]
- [x] CHK009 「足し合わせ」の優先順位が一意か。[Spec §FR-008]

## 食い違い(Consistency)

- [x] CHK010 US4 の受け入れシナリオと FR-012〜FR-014 で、「送らない」と「閉じる」の扱いがそろっているか。[Consistency]
- [x] CHK011 FR-003 の送り先の決め方と、FR-012 の確かめの対象が矛盾しないか。[Consistency]
- [x] CHK012 FR-005 の控えの決めが、docs/データ構造.md の控えの決めと同じか。[Consistency、DF-1〜DF-5]
- [x] CHK013 制限モードの要件(FR-010、US3)と、確かめのダイアログ(Edge Cases)が食い違わないか。[Consistency]

## 受け入れの質(Acceptance Criteria Quality)

- [x] CHK014 成功基準が数えられるか。[Spec §SC-001〜SC-006]
- [x] CHK015 SC-005 の「23件」が、受け入れシナリオの数(5+6+3+9)と合うか。[Measurability]
- [x] CHK016 各要件が、シナリオ ID を挙げるか、挙げない理由を書いているか。[Traceability、§FR-015、§FR-017]

## 場面の網羅(Scenario Coverage)

- [x] CHK017 設定が両方にない場合と、片方だけにある場合が書かれているか。[Spec US2]
- [x] CHK018 マルチルートの場合が書かれているか。[Spec §FR-009]
- [x] CHK019 確かめの待ち中に設定が変わる場合が書かれているか。[Spec Edge Cases]
- [x] CHK020 信頼したあとに切り替わる流れが書かれているか。[Spec US3-3、§FR-011]

## 安全(Non-Functional)

- [x] CHK021 トークンの値を出さない場所(画面、ログ、通知、控え、ダイアログ)が列挙されているか。[Spec §FR-004、§SC-004]
- [x] CHK022 確かめの前に送らないことが要件になっているか。[Spec §FR-014、§SC-004]
- [x] CHK023 画面の文字を文字として出すことが要件になっているか。[Spec §FR-015]

## 前提と依存(Dependencies & Assumptions)

- [x] CHK024 006 との競合が前提または計画に書かれているか。[Spec Assumptions、Plan Constraints]
- [x] CHK025 設計の変更が必要な点が、Design Feedback の行になっているか。[Spec DF-1〜DF-5、Plan の2行(PR 未作成、proposed)]

## Notes

- CHK025 の plan の2行(docs/全体構成.md、docs/品質.md)は、設計の PR が未作成で、状態は proposed。行があるので閉じたものとして数える。
- 未解決の項目は0件。
