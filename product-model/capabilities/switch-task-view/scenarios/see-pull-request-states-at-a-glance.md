---
kind: primary
routes:
  editor: エディタ
steps:
  - text: 利用者が、課題と開いているプルリクエストかマージリクエストのある案件で、一覧を選ぶ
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
  - text: 製品が、各タスクの元のサービスと種類をアイコンで見せ、開いているプルリクエストとマージリクエストには、下書きか、承認、CI、競合の印を小さく添える
    kind: product
    actor: user
    entities:
      - entity: task
        effect: reads
        facts:
          - Title
          - Kind
          - Service
          - Status
          - Review
          - CI
          - Conflict
    contexts:
      editor:
        place: editor-extension::task-board
---

# プルリクエストの状態をひと目で見る

## Trigger

利用者が、課題と開いているプルリクエストかマージリクエストのある案件で、一覧かガントチャートを見る。

## Outcome

どのタスクも、元のサービス(Backlog、GitHub、GitLab)と種類(課題、プルリクエスト、マージリクエスト)がアイコンで分かる。
アイコンに重ねると、サービスと種類の名前が出る。

開いているプルリクエストとマージリクエストには、次の印が並び、行を開かずに状態が分かる。

- 下書きなら「下書き」
- 承認済みか、要修正か、未承認か
- CI が成功か、失敗か、実行中か。CI がないものには出さない
- 競合していれば「競合」
- 状態を読めなかったものは、承認、CI、競合の代わりに「不明」

印は文字を持ち、色だけに頼らない。マージ済みと閉じたものには、承認、CI、競合の印を出さない。
