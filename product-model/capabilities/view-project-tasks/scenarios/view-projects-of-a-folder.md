---
kind: primary
routes:
  editor: エディタ
steps:
  - text: 利用者が、案件を書いた設定のある、信頼したフォルダーを開く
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
  - text: 製品が、そのフォルダーの設定の案件だけを、案件の一覧に見せる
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

# フォルダーの案件を見る

## Trigger

利用者が、案件を書いた設定(`.vscode`)のある、信頼したフォルダーを開く。

## Outcome

案件の一覧には、そのフォルダーの設定の案件だけが並び、利用者の設定の案件は出ない。
フォルダーの設定に案件がなければ、利用者の設定の案件が並ぶ。
担当者の対応表も同じく、フォルダーの設定にあればそれを使い、なければ利用者の設定の対応表を使う。
トークンの割り当ても、フォルダーの設定に書ける。フォルダーの設定が、利用者の設定にない送り先へトークンを送るときは、送る前に利用者に確かめる。
