---
kind: validation
routes:
  editor: エディタ
steps:
  - text: 利用者が案件の一覧を開く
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
  - text: 設定の案件の1つに、取得元が1つもない
    kind: condition
    entities:
      - entity: project
        effect: reads
        facts:
          - Name
          - Connections
    contexts:
      editor:
        place: editor-extension::project-tree
  - text: 製品が、その案件を一覧に出さず、どの案件の取得元が足りないかを伝える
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

# 取得元のない案件を見る

## Trigger

利用者が、取得元を1つも書いていない案件を設定したまま、案件の一覧を開く。

## Outcome

その案件は一覧に出ず、管理ツールへも取りに行かない。利用者には、どの案件の取得元が足りないかが伝わる。
他の案件は、いつもどおり一覧に出る。
