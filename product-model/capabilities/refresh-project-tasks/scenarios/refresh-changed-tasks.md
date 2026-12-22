---
kind: primary
routes:
  editor: エディタ
steps:
  - text: 利用者が更新を押す
    kind: actor
    actor: user
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、案件のつなぎ先ごとに、前回から変わった課題を取りに行く
    kind: product
    actor: user
    entities:
      - entity: project
        effect: reads
        facts:
          - Connections
          - Last refreshed
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、取った内容でタスクを置き換え、最後に取った時刻を新しくする
    kind: product
    actor: user
    entities:
      - entity: task
        effect: changes
        facts:
          - Title
          - Status
          - Assignee
          - Start date
          - Due date
      - entity: project
        effect: changes
        facts:
          - Last refreshed
    contexts:
      editor:
        place: editor-extension::task-board
---

# 変わった課題だけを取り直す

## Trigger

利用者が、課題の画面で更新を押す。

## Outcome

前回から変わった課題が新しい内容になり、変わっていない課題はそのまま残る。最後に取った時刻が新しくなる。
