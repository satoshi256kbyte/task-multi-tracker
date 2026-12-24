# Research: プルリクエストとマージリクエスト

NEEDS CLARIFICATION はなし。docs/ がすでに決めていない隙間だけを書く。

## R-01 GitHub の課題とプルリクエストの見分け

- Decision: 課題の API の項目 `pull_request` があるものをプルリクエストとする。状態は FR-005 の表で写す。
- Rationale: 1回の呼び出しで両方が取れ、呼び出しが増えない(FR-003、SC-004)。
- Alternatives: プルリクエスト専用の API は、呼び出しが2倍になるので採らない。

## R-02 GitLab の取得の順と続き

- Decision: 課題を取り終えてから、マージリクエストを取る。ページは両方を合わせて数え、続きに `stream` を持つ。
- Rationale: 上限で止まったとき、どちらの途中かを失わない(FR-006、SC-005)。
- Alternatives: 別々の上限は、1取得元あたりの通信が増えるので採らない。

## R-03 上限で取りきれなかった更新

- Decision: 001 の R-03 のとおり、`fetchedAt` を進めない。マージリクエストにも同じに適用する。
- Rationale: 取れなかった古い側の変更を、次回の差分が飛ばさないため。

## R-04 版 1 の控え

- Decision: 版が 2 でない控えは使わず、空から始める。移行はしない(FR-011)。
- Rationale: `kind` を持たない控えを読み替えると、種類の誤りが残る。001 と同じ決まり。

## R-05 続きの検査

- Decision: `stream` は2つの語、ページ番号は 1〜20 の整数だけ許し、外れたら控えを使わない(FR-006)。
- Rationale: 壊れた控えで、存在しない位置から取らないため。

## R-06 テストの割り当て

- Decision: 新しいシナリオ `list-pull-requests-only` の E2E を1本足す。状態の写しはユニットとプロパティで確かめる。
  既存の E2E は、`hide-a-service`、`refetch-in-several-rounds` などに PR と MR を足して確かめる。
- Rationale: constitution IV。ビジネスロジック以外は E2E だけ。

## R-07 product-model/ のシナリオ

- Decision: `list-pull-requests-only` は PR #15 で product-model/ に入っている。#17 は、下書きの状態、閉じたものの並び、ガントの件数を足す。機能の PR は #17 のマージ後に出す。
- Rationale: 実装中に product-model/ を書き換えない(AGENTS.md)。
