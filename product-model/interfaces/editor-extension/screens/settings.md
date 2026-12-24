---
entities:
  - entity: project
    shows:
      - Name
      - Key
      - Connections
    collects:
      - Name
      - Key
      - Connections
  - entity: token-assignment
    shows:
      - URL prefix
      - Service
      - Environment variable
      - Token present
    collects:
      - URL prefix
      - Service
      - Environment variable
  - entity: member
    shows:
      - Name
      - Accounts
    collects:
      - Name
      - Accounts
---

# 設定の画面

案件、トークンの割り当て、担当者の対応表を、表の形で足したり、直したり、消したりする場所。
保存先として、利用者の設定か、開いたフォルダーの設定を選ぶ。

## Intent

設定のファイルを手で書かずに、間違いをその場で知りながら設定できるようにする。
