# Research: 呼び出しの上限の扱い

製品の振る舞いは [product-model/](../../product-model/product.md)、決まりは [docs/外部API.md](../../docs/外部API.md#呼び出しの上限) が正。
ここには、作り方の選び方だけを書く。

## R-01 ヘッダーはどこで読むか

- Decision: `requestJson`(`src/adapters/http.ts`)で、返事ごとに読む。`CallMeter` が数と最後の残りを持つ。
- Rationale: 4つのアダプターが同じ入口を通るため、1か所で数えれば抜けがない。
- Alternatives: アダプターごとに読む(重複する)。`fetch` を包む(通信先の検査と二重になる)。

## R-02 上限の判定は純粋な関数にする

- Decision: `classifyRateLimit(service, status, headers, now)` を `src/core/rate-limit.ts` に置く。`headers` は小文字の名前の辞書。
- Rationale: FR-009 の「どんな値でも結果が決まった形」をプロパティテストで確かめられる。
- Alternatives: `http.ts` の中に書く(通信に依存しないテストができなくなる)。

## R-03 残りが 0 の成功の返事

- Decision: `requestJson` は、その返事を普通に返し、`CallMeter.exhausted` を立てる。`collectPages` に
  `shouldStop`(`exhausted`)を渡し、立ったらそのページの内容を使って止める。コメントと状態の読み取りは、始める前に `exhausted` を見る。
- Rationale: 返事の中身を捨てない(FR-004)。止めたあとの呼び出しを 0 回にする(SC-003)。
- Alternatives: 例外で止める(取れた分を失う)。

## R-04 「あとに呼ぶ予定のページが残っている」の判定

- Decision: `collectPages` の結果の `next` が `null` でなければ、残りがある。`null` なら、取りきれたもの(spec の表の2行目)。
- Rationale: 既存の `complete` と `next` で表せる。新しい項目を足さない。
- Alternatives: 別の印を足す(`next` と食い違う恐れがある)。

## R-05 取得元をまたぐ止め方(FR-011)

- Decision: 更新(または全部取り直し)の1回ごとに `RateLimitGate`(取得元の `key` から `SourceError` への写し)を作り、
  `refreshSources` と `refetchSources` に渡す。上限に当たった取得元は登録し、同じ更新の、同じ `key` の以降の呼び出しは、
  通信せずに登録された `SourceError` を返す。
- Rationale: 取得元の `key` は案件をまたいで共通。メモリだけなので、次の更新では空になる(FR-007)。
- Alternatives: 控えに保存する(待つ時間が残っていても押せば呼ぶ決まりに反する)。`RunLock` に持たせる(関心が違う)。

## R-06 GitHub の GraphQL の上限

- Decision: HTTP の状態の番号とヘッダーで判定できるものだけを扱う。GraphQL の本文の `errors` は、今のとおり失敗として扱い、
  上限とは見分けない。
- Rationale: [docs/外部API.md](../../docs/外部API.md#呼び出しの上限) に本文での判定の決めがない。決めがないものを実装で足さない。
- Alternatives: `errors` の種類を読む(docs にない振る舞いを足すことになる)。

## R-07 時刻の渡し方

- Decision: `Date.now()` を直接呼ばず、`RefreshDeps.now()` の値を `classifyRateLimit` に渡す。
- Rationale: 純粋に保ち、ユニットテストで固定の時刻にできる。

## 未解決

なし。NEEDS CLARIFICATION は残っていない。
