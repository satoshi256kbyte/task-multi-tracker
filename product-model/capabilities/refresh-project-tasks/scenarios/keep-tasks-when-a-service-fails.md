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
  - text: 取得元の1つが、認証の失敗か通信の失敗で答えない
    kind: condition
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、その取得元のタスクを前回の内容のまま残す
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
  - text: 製品が、どの取得元が、なぜ失敗したかを伝える
    kind: product
    actor: user
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
---

# 失敗した取得元の課題を残す

## Trigger

利用者が更新を押したが、取得元の1つが、期限切れのトークンや通信の失敗で答えない。

## Outcome

失敗した取得元の課題は前回の内容のまま残り、他の取得元は新しくなる。利用者には、失敗した取得元と、
トークンの期限切れかどうかが伝わる。
