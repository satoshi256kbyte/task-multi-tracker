---
kind: edge
routes:
  editor: エディタ
steps:
  - text: 利用者が、課題とプルリクエストかマージリクエストのある案件で、一覧を選ぶ
    kind: actor
    actor: user
    entities:
      - entity: project
        effect: reads
        facts:
          - Name
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、課題とプルリクエストとマージリクエストを、種類と状態とともに見せる
    kind: product
    actor: user
    entities:
      - entity: task
        effect: reads
        facts:
          - Title
          - Kind
          - Status
          - Assignee
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 利用者が、ガントチャートを選ぶ
    kind: actor
    actor: user
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、課題を期間の棒で見せ、つながらないプルリクエストとマージリクエストは一覧にあることを伝える
    kind: product
    actor: user
    entities:
      - entity: task
        effect: reads
        facts:
          - Title
          - Kind
          - Start date
          - Due date
    contexts:
      editor:
        place: editor-extension::task-board
---

# プルリクエストとマージリクエストを一覧だけで見る

## Trigger

利用者が、課題とプルリクエストかマージリクエストのある案件で、一覧とガントチャートを切り替える。

## Outcome

一覧には、課題とプルリクエストとマージリクエストが混ざって並び、種類と、マージ済みかどうかが分かる。
ガントチャートには課題の棒が並び、つながらないプルリクエストとマージリクエストは、数と、一覧で見られることが分かる。
