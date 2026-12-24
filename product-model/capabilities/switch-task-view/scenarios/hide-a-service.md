---
kind: primary
routes:
  editor: エディタ
steps:
  - text: 利用者が、サービスの印を外す
    kind: actor
    actor: user
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、そのサービスのタスクを画面から隠す
    kind: product
    actor: user
    entities:
      - entity: task
        effect: reads
        facts:
          - Service
    contexts:
      editor:
        place: editor-extension::task-board
---

# サービスを隠す

## Trigger

利用者が、課題の画面で、サービスの印を外す。

## Outcome

そのサービスの課題が画面から消え、他のサービスの課題だけが残る。手元の課題は消えない。ガントチャートの、
プルリクエストとマージリクエストが一覧にあることの案内の件数も、見えているサービスの分だけになる。
