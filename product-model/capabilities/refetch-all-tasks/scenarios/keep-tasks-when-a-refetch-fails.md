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
  - text: 取得元の1つが、認証の失敗か通信の失敗で答えない
    kind: condition
    entities: []
    contexts:
      editor:
        place: editor-extension::project-tree
  - text: 製品が、答えた取得元のタスクを取り直し、答えない取得元のタスクは消さずに前回の内容のまま残す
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
  - text: 製品が、どの取得元が、なぜ失敗したかを伝え、もう一度選ぶよう伝える
    kind: product
    actor: user
    entities: []
    contexts:
      editor:
        place: editor-extension::project-tree
---

# 全部取り直しで失敗した取得元の課題を残す

## Trigger

利用者が全部取り直すを選んだが、取得元の1つが、期限切れのトークンや通信の失敗で答えない。

## Outcome

答えた取得元の課題は元のサービスと同じになる。答えない取得元の課題は、取れなかったことを理由に消えず、前回の
内容のまま残る。利用者には、失敗した取得元と理由、もう一度選べばよいことが伝わる。
