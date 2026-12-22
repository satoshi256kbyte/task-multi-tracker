---
kind: edge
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
  - text: つなぎ先の1つが、認証の失敗か通信の失敗で答えない
    kind: condition
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、そのつなぎ先のタスクを前回の内容のまま残す
    kind: product
    actor: user
    entities:
      - entity: task
        effect: reads
        facts:
          - Service
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、どのつなぎ先が、なぜ失敗したかを伝える
    kind: product
    actor: user
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
---

# 失敗したつなぎ先の課題を残す

## Trigger

利用者が更新を押したが、つなぎ先の1つが、期限切れのトークンや通信の失敗で答えない。

## Outcome

失敗したつなぎ先の課題は前回の内容のまま残り、他のつなぎ先は新しくなる。利用者には、失敗したつなぎ先と、
トークンの期限切れかどうかが伝わる。
