---
kind: validation
routes:
  editor: エディタ
steps:
  - text: 利用者が、設定の画面で、形の違う URL や、ほかの案件と重なる名前かキーを入れて、保存を押す
    kind: actor
    actor: user
    entities:
      - entity: project
        effect: changes
        facts:
          - Name
          - Key
          - Connections
    contexts:
      editor:
        place: editor-extension::settings
  - text: 製品が、保存せず、どの項目がどう違うかを、その項目の横に見せる
    kind: product
    actor: user
    entities:
      - entity: project
        effect: reads
        facts:
          - Name
          - Key
          - Connections
    contexts:
      editor:
        place: editor-extension::settings
---

# 間違った設定を保存しない

## Trigger

利用者が、設定の画面で、形の違う URL や、ほかの案件と重なる名前かキーを入れて、保存を押す。

## Outcome

設定は保存されず、入れた内容は画面に残る。どの項目がどう違うかが、その項目の横に出る。直してから、もう一度保存できる。
