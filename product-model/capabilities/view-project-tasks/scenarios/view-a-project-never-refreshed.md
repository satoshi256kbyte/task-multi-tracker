---
kind: edge
routes:
  editor: エディタ
steps:
  - text: 利用者が、まだ一度も更新していない案件を選ぶ
    kind: actor
    actor: user
    entities:
      - entity: project
        effect: reads
        facts:
          - Name
    contexts:
      editor:
        place: editor-extension::project-tree
  - text: まだ取った課題がない
    kind: condition
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、課題がまだないことと、更新を押すよう伝える
    kind: product
    actor: user
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
---

# 一度も更新していない案件を見る

## Trigger

利用者が、課題をまだ一度も取っていない案件を選ぶ。

## Outcome

管理ツールへは取りに行かず、空の画面と、更新を押すよう伝える文が出る。
