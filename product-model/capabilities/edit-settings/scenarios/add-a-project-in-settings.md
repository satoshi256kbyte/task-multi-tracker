---
kind: primary
routes:
  editor: エディタ
steps:
  - text: 利用者が、設定の画面で案件を足し、名前、キー、取得元の URL を入れて保存する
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
  - text: 製品が、選んだ保存先に設定を書き、案件の一覧に新しい案件を見せる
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
        place: editor-extension::project-tree
---

# 設定の画面で案件を足す

## Trigger

利用者が、設定の画面を開き、案件を足して、名前、キー、取得元の URL を入れ、保存する。

## Outcome

選んだ保存先(利用者の設定か、開いたフォルダーの設定)に案件が書かれ、案件の一覧に新しい案件が並ぶ。
保存しないで閉じると、閉じたあとに、保存していない変更があったことが知らされ、開き直せる。管理ツールへは、利用者が更新を押すまで取りに行かない。
