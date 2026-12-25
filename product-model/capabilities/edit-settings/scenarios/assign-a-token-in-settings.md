---
kind: primary
routes:
  editor: エディタ
steps:
  - text: 利用者が、設定の画面でトークンの割り当てを足し、URL の頭と環境変数の名前を入れる
    kind: actor
    actor: user
    entities:
      - entity: token-assignment
        effect: changes
        facts:
          - URL prefix
          - Service
          - Environment variable
    contexts:
      editor:
        place: editor-extension::settings
  - text: 製品が、その環境変数に値があるかどうかだけを見せる
    kind: product
    actor: user
    entities:
      - entity: token-assignment
        effect: reads
        facts:
          - Environment variable
          - Token present
    contexts:
      editor:
        place: editor-extension::settings
---

# 設定の画面でトークンを割り当てる

## Trigger

利用者が、設定の画面で、トークンの割り当ての行を足し、URL の頭と環境変数の名前を入れる。

## Outcome

保存したあとと、設定を読み込んだあとに、環境変数の名前の横に、値が「ある」か「ない」かが出る。キーのある案件があれば、キーを付けた名前についても出る。
入れている途中の名前には、「保存すると分かります」と出る。
トークンの値は、画面に出ず、入れることもできない。トークンは、これまでどおり環境変数に入れる。
