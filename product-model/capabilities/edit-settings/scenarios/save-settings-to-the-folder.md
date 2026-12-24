---
kind: edge
routes:
  editor: エディタ
steps:
  - text: 利用者が、信頼したフォルダーを開いて、設定の画面で保存先を「このフォルダー」にして保存する
    kind: actor
    actor: user
    entities:
      - entity: project
        effect: changes
        facts:
          - Name
          - Connections
    contexts:
      editor:
        place: editor-extension::settings
  - text: 製品が、フォルダーの設定に書き、利用者の設定は変えない
    kind: product
    actor: user
    entities:
      - entity: project
        effect: reads
        facts:
          - Name
    contexts:
      editor:
        place: editor-extension::project-tree
---

# 設定をフォルダーに保存する

## Trigger

利用者が、信頼したフォルダーを開き、設定の画面で保存先を「このフォルダー」にして保存する。

## Outcome

設定は、そのフォルダーの設定に書かれ、利用者の設定は変わらない。案件の一覧は、フォルダーの設定の案件になる。
フォルダーを開いていないときと、信頼していないフォルダーのときは、保存先に「このフォルダー」を選べない。
