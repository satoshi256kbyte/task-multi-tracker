---
kind: primary
routes:
  editor: エディタ
steps:
  - text: 利用者が、案件の一覧の「…」か、コマンドパレットから、設定を開く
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
  - text: 製品が、設定の画面を1つだけ開き、今の設定を見せる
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

# 設定の画面を開く

## Trigger

利用者が、案件の一覧の「…」か、コマンドパレットの「Task Multi Tracker: 設定を開く」を選ぶ。

## Outcome

設定の画面が開き、今の設定が並ぶ。すでに開いていれば、新しく開かずに、その画面が前に出る。
開いただけでは、設定は変わらず、管理ツールへも取りに行かない。
