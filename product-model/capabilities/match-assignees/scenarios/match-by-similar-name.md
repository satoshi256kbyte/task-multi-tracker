---
kind: edge
routes:
  editor: エディタ
steps:
  - text: 利用者が、課題の一覧を開く
    kind: actor
    actor: user
    entities:
      - entity: task
        effect: reads
        facts:
          - Assignee
    contexts:
      editor:
        place: editor-extension::task-board
  - text: 製品が、大文字小文字、空白、半角の記号だけが違う表記を、同じ人として見せる
    kind: product
    actor: user
    entities:
      - entity: task
        effect: reads
        facts:
          - Assignee
          - Service
    contexts:
      editor:
        place: editor-extension::task-board
---

# 表記の近い担当者を自動でまとめる

## Trigger

対応表にない担当者が、同じサービスでも別のサービスでも、大文字小文字、空白(全角も含む)、半角の記号だけ違う表記で出ている。

## Outcome

同じ人として、文字コード順で一番前の表記で出る。順番や取得のしかたで、表示は変わらない。表記が2種類以上ある組は、元の表記とサービスを、ポインターを合わせると見られる。表示名は100文字で切る。自動でまとめた組は、コマンドで一覧にして確かめられる。一覧は、対応表の人、自動の人、決まらない人の順に出て、自動の組に印が付く。
