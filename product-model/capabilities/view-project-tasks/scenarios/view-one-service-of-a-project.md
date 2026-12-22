---
kind: edge
routes:
  editor: エディタ
steps:
  - text: 利用者が案件の下のサービスを1つ選ぶ
    kind: actor
    actor: user
    entities:
      - entity: project
        effect: reads
        facts:
          - Connections
    contexts:
      editor:
        place: editor-extension::project-tree
  - text: 製品が、そのサービスのタスクだけを見せる
    kind: product
    actor: user
    entities:
      - entity: task
        effect: reads
        facts:
          - Title
          - Status
          - Due date
          - Service
    contexts:
      editor:
        place: editor-extension::task-board
---

# 案件の1つのサービスの課題だけを見る

## Trigger

利用者が、案件の一覧で、案件の下のサービスを選ぶ。

## Outcome

同じ課題の画面が、選んだサービスの課題だけを見せる状態で開く。利用者は、あとから他のサービスを足せる。
