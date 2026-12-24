# Contract: 控え(`cache.json`)の差分

001 の [cache-file.md](../../001-mvp-task-board/contracts/cache-file.md) に、次を足す。型は
[docs/データ構造.md](../../../docs/データ構造.md#控えcachejson) と同じ。

| 性質 | 内容 | 要件 |
| --- | --- | --- |
| 版 | `version: 2` 以外は使わず、空から始める | FR-011 |
| 種類 | 各タスクが `kind` を持つ | FR-001 |
| 続き | `stream` は `issues` か `merge_requests`。`next` のページ番号は 1〜20 の整数。外れたら控え全体を使わない | FR-006 |
| 持たないもの | トークン、URL のクエリ。001 と同じ | FR-012 |
