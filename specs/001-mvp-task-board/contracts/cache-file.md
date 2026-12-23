# Contract: 控え(`cache.json`)

型は [docs/データ構造.md](../../../docs/データ構造.md#控えcachejson) の `CacheFile` と同じ。ここには守る性質だけを書く。

| 性質 | 内容 | 要件 |
| --- | --- | --- |
| 場所 | `globalStorageUri` の中の1ファイル | constitution VI |
| 版 | `version: 1` 以外は使わず、空から始める | docs/データ構造.md |
| 書き込み | 一時ファイルに書いて名前を変える | docs/データ構造.md |
| 持たないもの | トークン、URL のクエリ、エラーの詳細、通信の例外の文 | FR-014、SC-006 |
| 読むとき | 通信しない。ファイルがない、壊れている場合は空から始める | FR-010 |
| 消すとき | 保存のときに、どの案件も使わない取得元の項目を消す | Clarifications Q3 |
| 共有 | 取得元ごとに1項目。複数の案件が同じ項目を読む | Clarifications Q5 |
