---
kind: primary
routes:
  editor: エディタ
steps:
  - text: 利用者が案件の名前を選ぶ
    kind: actor
    actor: user
    entities:
      - entity: project
        effect: reads
        facts:
          - Name
    contexts:
      editor:
        place: editor-extension::project-tree
  - text: 製品が、前回取ったタスクを、全部のサービスを混ぜ、完了していないものを先に、その中で期限の近い順に見せる
    kind: product
    actor: user
    entities:
      - entity: task
        effect: reads
        facts:
          - Title
          - Status
          - Assignee
          - Start date
          - Due date
          - Service
      - entity: project
        effect: reads
        facts:
          - Last refreshed
    contexts:
      editor:
        place: editor-extension::task-board
---

# 案件の全サービスの課題を見る

## Trigger

利用者が、案件の一覧で案件の名前を選ぶ。

## Outcome

その案件の Backlog、GitHub、GitLab の課題が1つの画面に混ざって並び、最後に取った時刻が分かる。並びは、
完了していない課題が先で、その中で期限の近い順になる。期限のない課題と、完了した課題は後ろに並ぶ。閉じたものと
マージ済みのプルリクエストとマージリクエストも、完了したものと同じく後ろに並ぶ。
