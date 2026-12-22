# Requirements Quality Checklist: MVP 課題ボード

**Purpose**: 要件の書き方(完全性、明確さ、一貫性、網羅)を確かめる。実装の確認ではない。

**Created**: 2026-12-22

**Feature**: [spec.md](../spec.md)

チェックの印は、レビューする人が付ける。「状況」は、第1回の評価の結果である。

## Completeness

- [ ] CHK001 失敗の種類ごとの伝え方が、すべての更新の経路(更新、全部取り直し)で決まっているか [FR-015] — 閉じた
- [ ] CHK002 実行中の表示と、更新と全部取り直しの同時実行の扱いが決まっているか [FR-004] — 閉じた(全部取り直し中も拒否、ステータスバーを追記)
- [ ] CHK003 控えがない、壊れている、版が違うときの起動時の扱いが要件にあるか [FR-021] — 閉じた(FR-021 を追加)
- [ ] CHK004 キーボードだけの操作の要件があるか [Gap] — 閉じた(Design Feedback に行を追加)
- [ ] CHK005 取得元が0件の案件の扱いが、シナリオを持たない理由とともに書かれているか [Edge Cases] — 閉じた(Design Feedback の product-model/ の行)

## Clarity

- [ ] CHK006 「最後に取った時刻」が、範囲と取りきれなかったときの扱いまで決まっているか [FR-004] — 閉じた(取りきれない取得元は進めないを追記)
- [ ] CHK007 「ホストが完全一致」の比べ方(大文字小文字、`@`、ポート)が書かれているか [FR-009、SC-008] — 閉じた
- [ ] CHK008 「取りきれない」の境目(20ページ)が数字で決まっているか [plan Constraints] — 閉じた

## Consistency

- [ ] CHK009 FR-004 の時刻の更新と、FR-016 の取りきれない更新が食い違わないか [FR-004、FR-016] — 閉じた(FR-004 を直した)
- [ ] CHK010 Edge Cases と Clarifications のサービスを隠す状態の扱いが一致しているか [Edge Cases] — 閉じた
- [ ] CHK011 spec と plan の Design Feedback の行が一致しているか [spec、plan] — 閉じた(行を足し、出どころの行番号を直した)

## Acceptance Criteria Quality

- [ ] CHK012 すべての FR に、対応するシナリオ id か成功基準があるか [FR-001〜FR-021] — 閉じた
- [ ] CHK013 SC-005 の「11シナリオ」が製品モデルの数と合っているか [SC-005] — 閉じた
- [ ] CHK014 性能の要件が、数値なしの理由とともに書かれているか [SC-001 欠番、research R-07] — 閉じた

## Dependencies & Assumptions

- [ ] CHK015 docs/ と product-model/ に変更が要る点が、すべて Design Feedback にあるか [Design Feedback] — 閉じた(9行。設計の PR は未作成で、tasks の前に要る)
