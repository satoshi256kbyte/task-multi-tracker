---
kind: primary
routes:
  editor: エディタ
steps:
  - text: 利用者が、Backlog の課題の一覧を CSV で書き出し、決めた場所に置く
    kind: actor
    actor: user
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 利用者が更新を押す
    kind: actor
    actor: user
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、管理ツールへは取りに行かず、その CSV を読んで、その取得元のタスクを丸ごと置き換える
    kind: product
    actor: user
    entities:
      - entity: project
        effect: reads
        facts:
          - Connections
      - entity: task
        effect: changes
        facts:
          - Title
          - Status
          - Assignee
          - Start date
          - Due date
          - Linked tasks
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、最後に取った時刻を、CSV のファイルの更新時刻にする
    kind: product
    actor: user
    entities:
      - entity: project
        effect: changes
        facts:
          - Last refreshed
    contexts:
      editor:
        place: editor-extension::task-board
---

# Backlog の CSV で更新する

## Trigger

利用者が、Backlog の課題の一覧を CSV で書き出して置いたあと、更新を押す。

## Outcome

Backlog の API キーを渡さずに、その取得元のタスクが CSV の中身になる。CSV にない課題は外れる。
最後に取った時刻は、CSV のファイルの更新時刻になる。CSV がないか、形が違うときは、前回のまま残り、どの取得元かが伝わる。
