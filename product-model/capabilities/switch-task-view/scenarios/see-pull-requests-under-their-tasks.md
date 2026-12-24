---
kind: primary
routes:
  editor: エディタ
steps:
  - text: 利用者が、ガントチャートを選ぶ
    kind: actor
    actor: user
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、課題の棒の下に、つながった完了していないプルリクエストとマージリクエストを枝として見せる
    kind: product
    actor: user
    entities:
      - entity: task
        effect: reads
        facts:
          - Title
          - Kind
          - Status
          - Due date
          - Linked tasks
    contexts:
      editor:
        place: editor-extension::task-board
---

# 課題の下にプルリクエストを枝で見る

## Trigger

利用者が、課題とプルリクエストかマージリクエストのある案件で、ガントチャートを選ぶ。

## Outcome

課題の棒の下に、つながったプルリクエストとマージリクエストが枝として並ぶ。期限が近い課題の枝が上に来るので、
期限が近い課題のプルリクエストとマージリクエストから対応できる。1つが複数の課題につながるときは、そのすべての下に出る。
つながりが、コメントにしか書かれていないものは、そのことが分かる。完了したものと、つながらないものは、枝に出ない。
