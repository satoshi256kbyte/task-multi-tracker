---
kind: primary
routes:
  editor: エディタ
steps:
  - text: 利用者が、課題の一覧を開く
    kind: actor
    actor: user
    entities:
      - entity: task
        effect: reads
        facts:
          - Assignee
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、対応表にある表記を、そのメンバーの名前でまとめて見せる
    kind: product
    actor: user
    entities:
      - entity: task
        effect: reads
        facts:
          - Assignee
          - Service
    contexts:
      editor:
        place: editor-extension::task-board
---

# 対応表で担当者をまとめる

## Trigger

利用者が、設定の対応表に人の表記を書いたうえで、課題の画面の一覧を開く。

## Outcome

対応表に書いた表記は、サービスが違っても、そのメンバーの名前で出る。対応表は、全案件で共通。表記は、大文字小文字、空白、半角の記号の違いを無視して照らす。同じ表記が複数のメンバーに書いてあるときは、上のメンバーにまとめる。
