---
kind: edge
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
  - text: 製品が、大文字小文字、空白、半角の記号だけが違う表記を、同じ人として見せる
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

# 表記の近い担当者を自動でまとめる

## Trigger

対応表にない担当者が、別のサービスで、大文字小文字、空白、半角の記号だけ違う表記で出ている。

## Outcome

同じ人として、最初に見つかった表記で出る。自動でまとめた組は、コマンドで一覧にして確かめられる。
