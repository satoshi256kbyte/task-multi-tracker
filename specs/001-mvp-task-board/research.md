# Research: MVP 課題ボード

Technical Context に NEEDS CLARIFICATION は残っていない。ここには、spec の要件と docs/ を突き合わせて見つけた
隙間と、その決めを書く。docs/ が決めていることは繰り返さない。

## R-01 リダイレクトとホストの検査

- Decision: `fetch` に `redirect: "manual"` を渡し、3xx は失敗として扱う(FR-018)。次ページの URL は、取得元のホストで
  `https://`(または許可した 127.0.0.1 と localhost の `http://`)のときだけ使う。検査は `src/adapters/http.ts` の
  1か所に置き、4つのアダプターが共有する。
- Rationale: 自動でたどると、`Authorization` ヘッダーが別のホストに送られるおそれがある。
- Alternatives considered: 同じホストだけたどる。FR-018 が `https://` 以外への移動も失敗にするので、手動の検査のほうが単純。

## R-02 エラーの文と URL の除去

- Decision: エラーを `SourceError { kind, sourceLabel, status? }` の種類で持ち、画面の文は `kind` から作る。
  通信の例外の文は捨てる(FR-014、FR-015)。URL を含む文字列を出す場所は作らない。
- Rationale: 文字列を後から消すより、元から文字列を持たないほうが漏れない。
- Alternatives considered: 出力時に URL を正規表現で消す。取りこぼしが出るので補助にとどめる(ログの `***` 置き換えは docs/セキュリティ.md のとおり)。

## R-03 更新が取りきれなかったときの `fetchedAt`

- Decision: 取りきれなかった更新は課題を統合するが、その取得元の `fetchedAt` を進めない。`complete: false` にする。
  → [plan.md](plan.md) の Design Feedback 行5。
- Rationale: Backlog は `updated` の新しい順で取る。20ページで止まると、残るのは古い側の変更である。
  `fetchedAt` を進めると、次回の `updatedSince` がその変更を飛ばす。
- Alternatives considered: 進めたうえで警告を出す。変更の取りこぼしが静かに起きるので採らない。
- 影響: FR-004 の「最後に取った時刻を新しくする」は、取りきれた取得元に限る。FR-016 は伝える内容だけを決めており、矛盾しない。

## R-04 排他(更新中の2回目)

- Decision: `extension` に、更新と全部取り直しで共有する1つの「実行中」の印を置く。印が立っていれば、更新も全部取り直しも
  受け付けない。Webview の `refresh` も同じ印で無視する(FR-004)。
- Rationale: 取得元を1つずつ呼ぶ直列の流れが前提で、控えへの書き込みが交差しない。
- Alternatives considered: キューに積む。MVP では不要(YAGNI)。

## R-05 続きの位置(全部取り直し)

- Decision: [data-model.md](data-model.md) の `RefetchProgress` を使う。更新は `refetch` を変えない(FR-017)。
  REST は「止まったページの1つ前」から続け、`seenIds` で最後に消えた課題を決める。
- Rationale: docs/全体構成.md の決めのとおり。ページのずれに強い。
- Alternatives considered: `updatedAt` の境界で続ける。作成順の古い順(docs/外部API.md)と合わない。

## R-06 共有する取得元の控え

- Decision: 控えのキーは取得元ごと(docs/データ構造.md)。同じ取得元を使う案件は同じ `SourceCache` を読む。
  設定の読み込み時に、全案件の取得元のキーの和集合を作り、控えの保存時に和集合にない項目を消す(Clarifications Q3、Q5)。
- Rationale: 控えを案件ごとに分けると、同じ API を2回呼ぶことになり、constitution III の趣旨に反する。
- Alternatives considered: 案件ごとに別々に保存する。Q5 で退けられた。

## R-07 性能の目標(SC-001 の扱い)

- Decision: 数値の閾値は MVP では置かない。描画は控えのメモリ上の配列だけを使い、通信を含まないことを SC-002 で確かめる。
- Rationale: 件数と計測の層が決まっておらず、一人用の MVP では閾値を守る手間が見合わない(VI)。
- Alternatives considered: 「1秒以内」を E2E に入れる。CI の機械の速さで揺れるので採らない。

## R-08 テストの割り当て

- Decision: [quickstart.md](quickstart.md) の対応表に従う。E2E は11シナリオに1つずつ、名前をシナリオの id にする。
  FR-009、FR-014、FR-018、FR-020 の SC-006〜SC-010 は、ユニット(MSW)とプロパティで確かめる。E2E は偽の API の
  リダイレクトと、ワークスペースの設定を使う1本ずつを、シナリオの E2E の中に含めず別枠で足す。
- Rationale: 製品の振る舞いはシナリオ、守りの決まりは技術の層で確かめるのが docs/品質.md の分担。
- Alternatives considered: 守りの確認もすべて E2E にする。遅く、原因の切り分けが難しい。

## R-09 spec の文言

- spec.md の Edge Cases 最後の行に「(仮の答え)」が残っているが、Clarifications Q5 で確定している。表記を
  消すだけの修正なので、`/speckit.analyze` の前に spec 側で直す(この計画では spec.md を変えない)。
