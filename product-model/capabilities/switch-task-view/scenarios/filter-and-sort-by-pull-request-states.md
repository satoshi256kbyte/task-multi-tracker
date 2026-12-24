---
kind: primary
routes:
  editor: エディタ
steps:
  - text: 利用者が、一覧で、札の種類を1つ以上選ぶ
    kind: actor
    actor: user
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、選んだ札のどれかを持つプルリクエストとマージリクエストだけを見せる
    kind: product
    actor: user
    entities:
      - entity: task
        effect: reads
        facts:
          - Kind
          - Status
          - Review
          - CI
          - Conflict
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 利用者が、並びを札の順にする
    kind: actor
    actor: user
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、競合、CI の失敗、要修正のような困っているものを上に並べる
    kind: product
    actor: user
    entities:
      - entity: task
        effect: reads
        facts:
          - Review
          - CI
          - Conflict
          - Due date
    contexts:
      editor:
        place: editor-extension::task-board
---

# プルリクエストを状態の札で絞り込み、並び替える

## Trigger

利用者が、課題とプルリクエストかマージリクエストのある案件の一覧で、札で絞るか、並びを変える。

## Outcome

選んだ札のどれかを持つプルリクエストとマージリクエストだけが並ぶ。課題と、マージ済みや閉じたものは隠れる。
何も選ばなければ、全部が並ぶ。札の種類ごとに、今見えている中でその札を持つものの数が分かる。

並びを札の順にすると、競合、CI の失敗、要修正、状態が不明、CI の実行中、未承認、下書き、承認済み、CI の成功の順に並び、
困っているものから対応できる。同じ札のものは、期限の順に並ぶ。

絞り込みと並びは、取りに行かずにすぐ変わり、手元の課題は変わらない。パネルを開き直すと、絞り込みなし、期限の順に戻る。
