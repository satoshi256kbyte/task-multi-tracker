---
kind: edge
routes:
  editor: エディタ
steps:
  - text: 前回の更新のあとで、プルリクエストかマージリクエストが承認されるか、CI が終わる
    kind: condition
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
  - text: 製品が、開いているプルリクエストとマージリクエストの承認、CI、競合を、前回から変わったかにかかわらず読み直して見せる
    kind: product
    actor: user
    entities:
      - entity: task
        effect: changes
        facts:
          - Review
          - CI
          - Conflict
    contexts:
      editor:
        place: editor-extension::task-board
---

# プルリクエストの状態を読み直す

## Trigger

前回の更新のあとで、プルリクエストかマージリクエストが承認されるか、CI が終わり、利用者が更新を押す。

## Outcome

承認、CI、競合の印が、今の状態になる。プルリクエストそのものの更新の時刻が変わっていなくても、読み直される。
状態を読むのに失敗したときは、読めなかったものの印が「不明」になり、課題とプルリクエストの取得は成功のまま残る。
取得元そのものから取れなかったとき(トークンの期限切れなど)も、その取得元の開いているプルリクエストとマージリクエストの印は「不明」になる。
古い印を、今の状態のように見せない。
