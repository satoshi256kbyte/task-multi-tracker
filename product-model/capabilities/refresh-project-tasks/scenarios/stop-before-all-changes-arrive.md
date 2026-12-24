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
  - text: 取得元の1つで、1回で取れる上限に届くか、返事の残りの数が 0 になるか、元のサービスに呼び出しが多すぎると断られる
    kind: condition
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、上限に届くか残りが 0 になったときは、あとの呼び出しをやめて取れた分でタスクを新しくし、断られたときは前回の内容のまま残す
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
  - text: 製品が、まだ変わった課題が残っていて全部取り直すで最後まで取れることか、時間をおいて押すこと(待つ時間が分かるときは、あと何分か)を伝える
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

上限に届いた取得元と、残りの数が 0 になった取得元は、取れた分だけが新しくなり、あとの呼び出しは行われない。断られた取得元は前回の内容のまま残る。どちらも最後に取った時刻は
進まない。断られた取得元は、時間をおいて更新を押せば取り直せる。上限に届いた取得元は、更新では続きを取らないので、
全部取り直すを選べば最後まで取れる。利用者には、時間をおいて押すことか、全部取り直すことが伝わる。待つ時間が分かるときは、あと何分かも伝わる。
