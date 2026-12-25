---
kind: edge
routes:
  editor: エディタ
steps:
  - text: 利用者が、設定の画面で保存先を「ユーザーの設定」と「このフォルダー」で切り替える
    kind: actor
    actor: user
    entities:
      - entity: project
        effect: reads
        facts:
          - Name
    contexts:
      editor:
        place: editor-extension::settings
  - text: 製品が、切り替えた保存先の今の中身を見せ、もう一方の保存先は変えない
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

# 保存先を切り替える

## Trigger

利用者が、信頼したフォルダーを開いて、設定の画面で保存先を「ユーザーの設定」と「このフォルダー」で切り替える。

## Outcome

画面は、切り替えた保存先の今の中身になる。もう一方の保存先は変わらない。
保存していない変更があれば、切り替える前に、捨ててよいかを聞かれる。
「このフォルダー」のときは、ユーザーの設定との関係(案件と対応表は足し合わせず、トークンの割り当ては足し合わせる)が1行で示される。
