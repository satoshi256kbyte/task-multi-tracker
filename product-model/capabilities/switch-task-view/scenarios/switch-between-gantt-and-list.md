---
kind: primary
routes:
  editor: エディタ
steps:
  - text: 利用者が、ガントチャートか一覧を選ぶ
    kind: actor
    actor: user
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、同じタスクを選んだ形で見せる
    kind: product
    actor: user
    entities:
      - entity: task
        effect: reads
        facts:
          - Title
          - Start date
          - Due date
    contexts:
      editor:
        place: editor-extension::task-board
---

# ガントチャートと一覧を切り替える

## Trigger

利用者が、課題の画面で、ガントチャートか一覧を選ぶ。

## Outcome

同じ課題が、選んだ形で並ぶ。管理ツールへは取りに行かない。
