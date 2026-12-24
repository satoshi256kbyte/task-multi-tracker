---
kind: validation
routes:
  editor: エディタ
steps:
  - text: 利用者が、案件を書いた設定のある、信頼していないフォルダーを開く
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
  - text: 製品が、そのフォルダーの設定の案件を使わず、利用者の設定の案件を見せる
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

# 信頼していないフォルダーの案件を使わない

## Trigger

利用者が、案件を書いた設定(`.vscode`)のある、信頼していないフォルダー(制限モード)を開く。

## Outcome

そのフォルダーの設定の案件、トークンの割り当て、担当者の対応表は使われず、管理ツールへも取りに行かない。案件の一覧には、利用者の設定の案件が並ぶ。
フォルダーを信頼すると、そのフォルダーの設定の案件に切り替わる。
