---
kind: edge
routes:
  editor: エディタ
steps:
  - text: 利用者が、サービスの下のつなぎ先を1つ選ぶ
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
  - text: 製品が、そのつなぎ先から来たタスクだけを見せる
    kind: product
    actor: user
    entities:
      - entity: task
        effect: reads
        facts:
          - Title
          - Status
          - Due date
          - Connection
    contexts:
      editor:
        place: editor-extension::task-board
---

# 案件の1つのつなぎ先の課題だけを見る

## Trigger

利用者が、案件の一覧で、サービスの下のリポジトリかプロジェクトを選ぶ。

## Outcome

同じ課題の画面が、選んだつなぎ先の課題だけを見せる状態で開く。利用者は、案件の全部に戻せる。
