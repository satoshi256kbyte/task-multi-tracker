# Contract: 控え(`cache.json`)の差分

002 の [cache-file.md](../../002-pull-requests/contracts/cache-file.md) に、次を足す。型は
[docs/データ構造.md](../../../docs/データ構造.md#控えcachejson) と同じ。

| 性質 | 内容 | 要件 |
| --- | --- | --- |
| 版 | `version: 4` 以外の控えは使わない。案内は出さず、空から始める。利用者は全部取り直す | FR-009 |
| 参照 | 各タスクが `refs` と `commentRefs` を持つ。要素は、タスクの `id` の形か `backlog-key:` の形だけ。外れたら控え全体を使わない | FR-009 |
| 続き | 各取得元が `commentsSince`(文字列か `null`)を持つ。外れたら控え全体を使わない | FR-009 |
| 引き継ぎ | 統合のとき、`commentRefs` と `review` は前の値を引き継ぐ。`review` は `null` か欠けなら `null` | FR-009 |
| 持たないもの | トークン、URL のクエリ、題名と本文とコメントの文。つながり。コメントの状態(途中、失敗) | FR-008、FR-010 |
