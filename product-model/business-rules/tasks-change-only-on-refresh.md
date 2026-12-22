---
appliesTo:
  - type: entity
    id: task
    effect: changes
  - type: entity
    id: task
    effect: removes
---

# 課題は利用者が取りに行ったときだけ変わる

課題の中身が変わるのは、利用者が更新か全部取り直すを選んだときだけ。画面を開いたときや、時間がたったときには、
管理ツールへ取りに行かない。

## Rationale

取引先のものも含む管理ツールに、利用者が知らない負荷をかけないため。
