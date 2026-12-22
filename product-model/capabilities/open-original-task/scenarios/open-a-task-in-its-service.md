---
kind: primary
routes:
  editor: エディタ
steps:
  - text: 利用者がタスクの題名を選ぶ
    kind: actor
    actor: user
    entities:
      - entity: task
        effect: reads
        facts:
          - Title
          - Original page
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、元の課題のページをブラウザで開く
    kind: product
    actor: user
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
---

# 課題を元のサービスで開く

## Trigger

利用者が、課題の画面で課題の題名を選ぶ。

## Outcome

元のサービスの課題のページが、ブラウザで開く。
