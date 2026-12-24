---
kind: edge
routes:
  editor: エディタ
steps:
  - text: 利用者が、課題の一覧を開く
    kind: actor
    actor: user
    entities:
      - entity: task
        effect: reads
        facts:
          - Assignee
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、決まらない表記を、そのままの名前で別の人として見せる
    kind: product
    actor: user
    entities:
      - entity: task
        effect: reads
        facts:
          - Assignee
    contexts:
      editor:
        place: editor-extension::task-board
---

# 決まらない担当者は別の人にする

## Trigger

対応表にも自動の比べ方にも当てはまらない担当者がいる。

## Outcome

元の表記のまま、別の人として出る。そろえると空になる表記(記号だけなど)も、元の表記のまま、別の人として出る。誤って同じ人にはしない。
