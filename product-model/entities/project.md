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
- **Last refreshed** — 課題を最後に取りに行った時刻
