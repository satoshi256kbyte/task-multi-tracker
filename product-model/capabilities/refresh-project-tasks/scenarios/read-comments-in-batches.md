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
  - text: 製品が、課題を取ったあと、取得元ごとにコメントをまとめて読み、課題とプルリクエストのつながりを新しくする
    kind: product
    actor: user
    entities:
      - entity: task
        effect: changes
        facts:
          - Linked tasks
    contexts:
      editor:
        place: editor-extension::task-board
  - text: コメントを1回で読める上限に届くか、コメントの取得に失敗する
    kind: condition
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、読めたところまでのつながりを使い、課題は取れた分で新しくし、もう一度更新を押すと続きから読むことを伝える
    kind: product
    actor: user
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
---

# コメントをまとめて読む

## Trigger

利用者が、更新を押す。

## Outcome

課題を取ったあと、コメントをまとめて読み、つながりが新しくなる。コメントの文は、保存も表示もしない。
コメントを読みきれない、または失敗したときも、課題は新しくなる。つながりは、読めたところまでが使われ、
もう一度更新を押すと、続きから読む。
