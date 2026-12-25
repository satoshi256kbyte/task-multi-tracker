# Requirements Quality Checklist: 設定の画面(settings-screen)

**Purpose**: 要件の書き方の品質を確かめる(実装の確認ではない)。重点は、安全(トークン、信頼)、検査と保存、外での変更

**Created**: 2026-12-25

**Feature**: [spec.md](../spec.md)、[plan.md](../plan.md)

**Depth**: 標準。読む人: PR のレビューをする人

> `[x]` は、レビューする人が、要件の品質を満たすと判断したことを表す。実装の完了ではない。
> 今回の見直しで、`[x]` は、spec.md か plan.md で閉じた項目と、Design Feedback の行にした項目。

## Requirement Completeness

- [x] CHK001 保存が成功したときの知らせと、「保存していない変更」の印の消える条件は書かれているか [Gap → FR-006 に追記]
- [x] CHK002 何も入れていない行と、保存ボタンの二重押しの扱いは書かれているか [Gap → Edge Cases に追記]
- [x] CHK003 受け取る値の大きさの上限と、超えたときの画面の知らせは要件にあるか [Gap → FR-028 を追加]
- [x] CHK004 キーボード操作と読み上げの名前の要件は、画面の全部品に書かれているか [Gap → FR-027 を追加]
- [x] CHK005 理由が見えないタブにあるときの気づかせ方は決まっているか [Gap → FR-011 に追記]
- [x] CHK006 担当者の対応表、外での変更、保存先の切り替え、開く入口に対応する製品モデルのシナリオは足されるか
  [Gap, Design Feedback 行7]

## Requirement Clarity

- [x] CHK007 「保存していない変更がある」は、判断できる言い方で定義されているか [Clarity, Spec §FR-006]
- [x] CHK008 「画面で扱える大きさ」は、数で決まっているか [Clarity, Spec §FR-028、research R-06]
- [x] CHK009 理由の文に入れてよい情報(場所と違いの種類だけ)は、はっきり書かれているか [Clarity, Spec §FR-011]
- [x] CHK010 値を調べてよい環境変数の名前の範囲と件数は、数えられる形で書かれているか [Clarity, Spec §FR-014]

## Requirement Consistency

- [x] CHK011 閉じるときの動きは、FR-019 と、製品モデルの `add-a-project-in-settings` で食い違っていないか
  [Consistency, Design Feedback 行2、#49 でマージ済み]
- [x] CHK012 `name` の重なりは、保存と読むときで違うことが、FR-005、FR-023、docs で同じ言い方か [Consistency]
- [x] CHK013 `assign-a-token-in-settings` の Outcome(行を足すと出る)と、FR-004(読み込みと保存のあとに出る)は合っているか
  [Conflict, Design Feedback 行7]
- [x] CHK014 FR-001 の入口は、docs/画面構成.md の「コマンド」の表と同じか [Consistency, Spec §FR-001]
- [x] CHK015 plan.md の要件の範囲(FR-001〜FR-028)は、spec.md の最後の番号と合っているか [Consistency]

## Acceptance Criteria Quality

- [x] CHK016 SC-001〜SC-006 は、数で確かめられる形(0回、100%)か [Measurability]
- [x] CHK017 FR-001〜FR-028 のどれにも、製品モデルのシナリオ id か「シナリオ未定、行7」が書かれているか [Traceability]
- [x] CHK018 SC-007 の「他の動き」の対象は、行7 が決まるまで決められない、と書かれているか [Dependency, Spec §SC-007]

## Scenario Coverage

- [x] CHK019 主な流れ(案件を足す、トークンを直す、フォルダーに保存する、対応表を直す)は、受け入れシナリオにあるか [Coverage]
- [x] CHK020 例外の流れ(形の違う行、書けない、信頼の取り消し、環境変数の名前が範囲外)は、要件にあるか [Coverage, Exception]
- [x] CHK021 回復の流れ(断られたあとに直して再保存、一部だけ書けたとき)は、要件にあるか [Coverage, Recovery, Spec §FR-022]
- [x] CHK022 外で設定が変わる流れは、変更のあるなし、自分の保存の2通りとも書かれているか [Coverage, Spec §FR-020]

## Non-Functional Requirements

- [x] CHK023 トークンの値を出さない要件は、画面、メッセージ、ログ、エラー、設定のすべてに書かれているか [Security, Spec §FR-013]
- [x] CHK024 画面から届く値を信用しない要件は、保存先、値、環境変数の調べ方のそれぞれにあるか [Security, Spec §FR-008、FR-012、FR-014]
- [x] CHK025 信頼していないフォルダーの設定を読まない要件と、新しい送り先の確認を飛ばさない要件はあるか [Security, Spec §FR-007、FR-024]
- [x] CHK026 通信しない要件は、開く、切り替える、保存するの3つとも書かれているか [Non-Functional, Spec §FR-018]
- [x] CHK027 理由の表示は、色だけに頼らない要件になっているか [Accessibility, Spec §FR-011]

## Dependencies & Assumptions

- [x] CHK028 007-project-tokens への依存(`key` の欄、キーを付けた名前)は、書かれているか [Dependency, Spec §Assumptions]
- [x] CHK029 docs/ に入っていない決まりは、Design Feedback の行と設計 PR の有無で追えるか [Traceability, plan.md]
- [x] CHK030 「同時に2つのウィンドウで直さない」という前提は、書かれているか [Assumption, Spec §Assumptions]

## Notes

- 今回の見直しで、spec.md に FR-027(キーボード操作と読み上げ)、FR-028(大きさの上限)を足し、FR-006、FR-011、Edge Cases を直した。
- 設計の変更が要る点は、既存の Design Feedback 行7(製品モデル)と、plan.md の3行(docs)にある。新しい行は足していない。
  plan.md の行は、設計 PR がまだないので proposed のまま(`/speckit.tasks` の前に設計 PR が要る)。
