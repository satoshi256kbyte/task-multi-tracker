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
- **Connections** — 課題を取りに行く先。Backlog のプロジェクト、GitHub のリポジトリ、GitLab のプロジェクト
- **Last refreshed** — 課題を最後に取りに行った時刻
