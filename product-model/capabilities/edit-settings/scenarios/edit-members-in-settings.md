---
kind: primary
routes:
  editor: エディタ
steps:
  - text: 利用者が、設定の画面で担当者の対応表に1人足し、名前と表記を入れて保存する
    kind: actor
    actor: user
    entities:
      - entity: member
        effect: changes
        facts:
          - Name
          - Accounts
    contexts:
      editor:
        place: editor-extension::settings
  - text: 製品が、選んだ保存先に対応表を書き、名前が重なるときは保存しない
    kind: product
    actor: user
    entities:
      - entity: member
        effect: reads
        facts:
          - Name
    contexts:
      editor:
        place: editor-extension::settings
---

# 設定の画面で担当者の対応表を直す

## Trigger

利用者が、設定の画面で担当者の対応表に1人足し、名前と表記を入れて保存する。

## Outcome

選んだ保存先に対応表が書かれ、課題の画面の担当は、次に開いたときから同じ名前にまとまる。
ほかの人と名前が重なるときは、何も書かれず、その名前の横に理由が出る。
