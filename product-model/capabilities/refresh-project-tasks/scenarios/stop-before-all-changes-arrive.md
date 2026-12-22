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
  - text: 取得元の1つで、1回で取れる上限に届くか、元のサービスに呼び出しが多すぎると断られる
    kind: condition
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、上限に届いたときは取れた分でタスクを新しくし、断られたときは前回の内容のまま残す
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
        place: editor-extension::task-board
  - text: 製品が、その取得元の最後に取った時刻を進めずに残す
    kind: product
    actor: user
    entities:
      - entity: project
        effect: reads
        facts:
          - Last refreshed
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、まだ変わった課題が残っていることか、時間をおいて押すことを伝える
    kind: product
    actor: user
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
---

# 変わった課題を取りきる前に止まる

## Trigger

利用者が更新を押したが、取得元の1つで、1回で取れる上限に届くか、元のサービスに呼び出しが多すぎると断られる。

## Outcome

上限に届いた取得元は取れた分だけが新しくなり、断られた取得元は前回の内容のまま残る。どちらも最後に取った時刻は
進まないので、次に更新を押せば、取れなかった変更から取り直せる。利用者には、もう一度押すことか、時間をおいて
押すことが伝わる。
