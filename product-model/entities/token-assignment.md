---
relations: []
---

# トークンの割り当て

どの取得元に、どの環境変数のトークンを使うかの決まり。トークンそのものは持たない。

## Information kept

- **URL prefix** — 当てはまる取得元の URL の頭
- **Service** — Backlog、GitHub、GitLab のどれか。URL のホストから分からないときに決める
- **Environment variable** — トークンを入れた環境変数の名前
- **Token present** — その環境変数に値があるか。値そのものは持たず、見せない
