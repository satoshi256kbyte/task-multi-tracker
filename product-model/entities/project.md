---
relations:
  - entity: task
    verb: holds
    cardinality: one-to-many
---

# 案件

利用者が見張る仕事のまとまり。Backlog、GitHub、GitLab のどこに課題があるかを束ねる。

## Information kept

- **Name** — 利用者が付けた案件の名前
- **Connections** — 課題を取りに行く先。1つの案件に、同じサービスのものをいくつでも持てる。
  Backlog のプロジェクト、GitHub のリポジトリ、GitHub Projects、GitLab のプロジェクトを、それぞれのページの URL で示す
- **Key** — 案件ごとのトークンを選ぶための短い名前。なくてもよい。あれば、その案件の画面はその案件のトークンを使い、なければ共通のトークンを使う
- **Last refreshed** — 課題を最後に取りに行った時刻
