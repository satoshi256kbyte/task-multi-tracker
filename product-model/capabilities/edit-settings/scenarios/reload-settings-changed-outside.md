---
kind: edge
routes:
  editor: エディタ
steps:
  - text: 利用者が、設定の画面を開いたまま、設定のファイルを手で書き換える
    kind: actor
    actor: user
    entities:
      - entity: project
        effect: reads
        facts:
          - Name
    contexts:
      editor:
        place: editor-extension::settings
  - text: 製品が、保存していない変更がなければ読み直し、あれば読み直すかどうかを利用者に選ばせる
    kind: product
    actor: user
    entities:
      - entity: project
        effect: reads
        facts:
          - Name
          - Connections
    contexts:
      editor:
        place: editor-extension::settings
---

# 外で変わった設定を読み直す

## Trigger

利用者が設定の画面を開いたまま、設定のファイルを手で書き換える。

## Outcome

保存していない変更がなければ、画面は今の設定に読み直される。
保存していない変更があれば、設定が外で変わったことが知らされ、読み直すか、入れた内容を残すかを選べる。
