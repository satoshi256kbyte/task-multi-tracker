---
kind: primary
routes:
  editor: エディタ
steps:
  - text: 利用者が、キーを付けた案件で更新を押す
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
  - text: 製品が、各取得元に、その案件のキーのトークンがあればそれを、なければ共通のトークンを使って取りに行き、課題を新しくする
    kind: product
    actor: user
    entities:
      - entity: project
        effect: reads
        facts:
          - Name
      - entity: task
        effect: changes
        facts:
          - Title
          - Status
    contexts:
      editor:
        place: editor-extension::task-board
---

# 案件のトークンで更新する

## Trigger

利用者が、キーを付けた案件の課題の画面で、更新を押す。

## Outcome

その案件のキーのトークンがある取得元は、そのトークンで取り、ない取得元は共通のトークンで取る。
同じ取得元を、キーのない案件や別のキーの案件にも入れていても、それぞれの案件の画面には、それぞれのトークンで取った課題が出て、混ざらない。
トークンは、共通のトークンと同じ、利用者が決めた送り先にだけ送られる。
