---
kind: validation
routes:
  editor: エディタ
steps:
  - text: 利用者が、送り先を決める設定を書いたフォルダーの案件で、更新を押す
    kind: actor
    actor: user
    entities:
      - entity: project
        effect: reads
        facts:
          - Name
    contexts:
      editor:
        place: editor-extension::task-board
  - text: フォルダーの設定が、これまでに送ったことのない送り先にトークンを送ろうとしている
    kind: condition
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、トークンの値は見せずに、どの環境変数のトークンをどのホストへ送るかを示し、送ってよいかを利用者に確かめる
    kind: product
    actor: user
    entities: []
    contexts:
      editor:
        place: editor-extension::task-board
---

# 新しい送り先へトークンを送る前に確かめる

## Trigger

利用者が、トークンの割り当てを書いたフォルダーの案件で更新を押し、そのフォルダーの設定が、利用者の設定では出てこない
「ホストと環境変数の組」でトークンを送ろうとする。

## Outcome

送る前に、どの環境変数のトークンをどのホストへ送るかが示され、利用者が送るかどうかを決める。トークンの値は示されない。
送ると決めた組は、そのフォルダーで覚えられ、次からは聞かれない。送らないと決めたときは、その取得元は取りに行かず、
送らなかったことが伝わり、次の更新でまた聞かれる。
