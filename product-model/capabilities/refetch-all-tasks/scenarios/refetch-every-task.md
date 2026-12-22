---
kind: primary
routes:
  editor: エディタ
steps:
  - text: 利用者が全部取り直すを選ぶ
    kind: actor
    actor: user
    entities: []
    contexts:
      editor:
        place: editor-extension::project-tree
  - text: 製品が、全部の案件のつなぎ先から、課題を全部取りに行く
    kind: product
    actor: user
    entities:
      - entity: project
        effect: reads
        facts:
          - Connections
    contexts:
      editor:
        place: editor-extension::project-tree
  - text: 製品が、元のサービスで消えたタスクを外す
    kind: product
    actor: user
    entities:
      - entity: task
        effect: removes
    contexts:
      editor:
        place: editor-extension::project-tree
---

# 課題を全部取り直す

## Trigger

利用者が、案件の一覧で、全部取り直すを選ぶ。

## Outcome

全部の案件の課題が、元のサービスと同じ並びになる。元で消えた課題は、画面からも消える。
