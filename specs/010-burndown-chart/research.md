# Research: バーンダウンチャート

製品の振る舞いは [docs/機能-見せ方の切り替え.md](../../docs/機能-見せ方の切り替え.md)、決まりは
[docs/データ構造.md](../../docs/データ構造.md)、[docs/外部API.md](../../docs/外部API.md)、[docs/画面構成.md](../../docs/画面構成.md) が正。
ここには、作り方の選び方だけを書く。

## R-01 どこで数えるか

- Decision: `src/core/burndown.ts` の純粋な関数 `computeBurndown(tasks, today)` に置く。Webview が、見えている課題で毎回呼ぶ。
- Rationale: サービスの印は Webview の中だけで切り替える決まりのため、拡張機能へ戻さずに数え直せる必要がある。
  Webview はすでに `src/core/` の関数(ガントの `ganttLayout` など)を使っている。FR-009 の純粋さも守れる。
- Alternatives: 拡張機能側で数えて点を送る(サービスの印のたびに往復が要り、画面構成.md の「Webview の中だけ」と食い違う。
  この食い違いは Design Feedback の2行目)。

## R-02 日ごとの残りの数え方

- Decision: 完了日(みなした日を含む)を日付ごとに数えた表を1回作り、期間の最初から累積する。
  最初の日の残りは、総件数から「最初の日以前の完了日」を引いた数。
- Rationale: O(N + D)。「期間より前に完了」「期間より後に完了」は、累積の式だけで決まり、特別な枝がいらない(spec の Edge Cases)。
- Alternatives: 日ごとに全課題を数える(O(N × D)。3,660 日 × 課題数で重い)。

## R-03 日付の扱い

- Decision: 日付は `YYYY-MM-DD` の文字列のまま持ち、日の並びは `Date.UTC` の整数日(1日 = 86,400,000 ms)で作る。今日は `Date` の地域の年月日から `YYYY-MM-DD` を作る。
- Rationale: 時差で日付がずれない([docs/データ構造.md](../../docs/データ構造.md))。UTC の整数日なら、夏時間で1日が23時間や25時間になる影響を受けない。
- Alternatives: `Date` の地域時刻で足し算する(夏時間の日で日数がずれる)。

## R-04 完了日が取れない完了済みの課題

- Decision: `closed` が true で `closedAt` が `null` の課題は、`updatedAt` の日付の部分(`toDate`)を完了日とみなす。
  みなした件数を結果に持ち、注記に出す(FR-007)。`updatedAt` が日付に読めないものは、みなさず、残りに数える(完了しても減らない側に倒す)。
- Rationale: docs/画面構成.md の決まりのとおり。`updatedAt` は取得元で必須(取れない課題は Task にしない)ので、読めない場合は通常起きない。
- Alternatives: 数えない(総件数と合わなくなる。Q1 で不採用)。

## R-05 期間が逆になるとき(Q: 推奨で確定)

- Decision: 期間の始まり(最も早い開始日)が終わり(最も遅い期限)より後になるときは、始まりを終わりに合わせ、1日だけの点にする。
- Rationale: 計算を止めずに、課題の日付が食い違う案件でも何かが見える。docs には決まりがなく、実装の細部なので、設計 PR は要らない。
- Alternatives: チャートを出さず理由を出す(利用者に直せる手段がない)。

## R-06 期間が1日だけのときの理想の線

- Decision: 理想の線は 0(最後の日の決まりを優先)。実線は、その日の残り。
- Rationale: 「最初の日の残りから最後の日の 0 へ」は、1日だと両立しない。最後の日が 0 であることが、理想の意味(納期に終わる)に合う。
  品質.md の性質は、期間が2日以上のときの決まりに直す(Design Feedback の3行目)。
- Alternatives: 1日だけのときは理想の線を出さない(凡例と図が変わる)。

## R-07 4サービスの完了日の取り方

- Decision: 取り方は [docs/外部API.md](../../docs/外部API.md) のとおり。GitHub の課題は `closed_at`、GitHub Projects は GraphQL の `Issue.closedAt`、
  GitLab の課題は `closed_at` の日付の部分。Backlog(API と CSV)は取れないので `null`。課題以外(PR、MR)は `null`。
- Rationale: 応答にすでにある項目で、呼び出しが増えない(FR-006、憲法 II、III)。GitHub Projects の GraphQL には `closedAt` を問い合わせの項目に足す。
- Alternatives: Backlog の更新履歴の API で完了日を取る(課題ごとの呼び出しになり、上限に当たりやすい。FR-006 が禁じる)。

## R-08 描画

- Decision: SVG の `<polyline>` 2本(実線、理想の線)と、目盛りの文字。座標は数値の属性だけ、文字は `textContent`。
  線の見分けは、実線を太く、理想の線を破線にし、凡例の文字(「実際の残り」「理想」)でも示す(FR-010)。色は VS Code のテーマの変数。
- Rationale: 既存のガントも SVG と DOM だけ。依存を足さない(憲法 VI)。破線と文字で、色がなくても分かる。
- Alternatives: グラフのライブラリ(依存が増え、CSP とバンドルの確認が要る)。
