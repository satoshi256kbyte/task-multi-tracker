---
kind: edge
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
  - text: 1つの取得元の課題が多く、1回で取れる上限に届く
    kind: condition
    entities: []
    contexts:
      editor:
        place: editor-extension::project-tree
  - text: 製品が、取れた分でタスクを新しくし、まだ取れていないタスクは前回の内容のまま残す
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
    contexts:
      editor:
        place: editor-extension::project-tree
  - text: 製品が、まだ課題が残っていることと、もう一度全部取り直すを選ぶよう伝える
    kind: product
    actor: user
    entities: []
    contexts:
      editor:
        place: editor-extension::project-tree
  - text: 利用者がもう一度全部取り直すを選ぶ
    kind: actor
    actor: user
    entities: []
    contexts:
      editor:
        place: editor-extension::project-tree
  - text: 製品が、止まったところから続けて取り、最後まで取れたら、元のサービスで消えたタスクを外す
    kind: product
    actor: user
    entities:
      - entity: task
        effect: removes
    contexts:
      editor:
        place: editor-extension::project-tree
---

# 課題を何回かに分けて全部取り直す

## Trigger

利用者が全部取り直すを選んだが、1つの取得元の課題が、1回で取れる上限より多い。

## Outcome

1回目は取れた分だけが新しくなり、まだ取れていない課題は消えずに残る。利用者がもう一度選ぶと続きから取り、
最後まで取れたときにだけ、元のサービスで消えた課題が画面から消える。
