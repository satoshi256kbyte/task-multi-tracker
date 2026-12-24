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
  - text: 製品が、今日の縦線と、各タスクの今日の時点の位置を結んだ線を、棒に重ねて見せる
    kind: product
    actor: user
    entities:
      - entity: task
        effect: reads
        facts:
          - Status
          - Start date
          - Due date
    contexts:
      editor:
        place: editor-extension::task-board
---

# 遅れをイナズマ線で見る

## Trigger

利用者が、課題の画面で、ガントチャートを選ぶ。

## Outcome

期限が今日より前で完了していないタスクで、線が左に曲がり、遅れの日数が文字で出る。完了したタスクと、期限が今日以降のタスクでは、線は今日の縦線の上を通る。
進捗率は使わない。管理ツールへは取りに行かない。利用者は、線の表示を切り替えられる。
