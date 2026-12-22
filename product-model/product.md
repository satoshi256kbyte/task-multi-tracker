---
id: task-multi-tracker
summary: Backlog、GitHub、GitLab の課題を案件ごとにまとめ、ガントチャートと一覧で見る、個人用のエディタ拡張機能。
category: productivity
tags:
  - single-user
limitations:
  - 課題は見るだけで、作成、更新、削除はしない。
  - 課題は利用者が更新を押したときだけ取りに行き、自動では取りに行かない。
  - 案件とつなぎ先は、利用者がエディタの設定に書く。画面からは作らない。
  - 一人で使う。共有や複数人のログインはない。
languages:
  - ja
---

# task-multi-tracker

複数の案件をかけもちする人のための、課題の見張り台。案件ごとに、Backlog、GitHub、GitLab の課題を
1つの画面に混ぜて、期限の並びと状態を見せる。

## Intent

案件ごとに管理ツールが違っても、今どの案件で何が迫っているかを1か所で分かるようにする。
元の管理ツールの課題には手を加えず、取りに行く回数も利用者が決める。
