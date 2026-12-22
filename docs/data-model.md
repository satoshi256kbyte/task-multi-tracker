# データの形

製品が持つ情報の意味は [`product-model/entities/`](../product-model/entities/) にある。ここには、ファイルと型の形だけを書く。

## 設定(`settings.json`)

```json
{
  "taskMultiTracker.projects": [
    {
      "name": "案件A",
      "sources": [
        { "type": "backlog", "projectKey": "PROJ_A" },
        { "type": "github", "repo": "org/repo-a" },
        { "type": "github", "repo": "org/repo-b", "project": { "owner": "org", "number": 3 } },
        { "type": "gitlab", "projectId": 123 }
      ]
    }
  ]
}
```

| 項目 | 型 | 必須 | 決まり |
| --- | --- | --- | --- |
| `name` | 文字列 | はい | 1〜100文字。案件の中で重ならない |
| `sources` | 配列 | はい | 1つ以上 |
| `backlog` の `projectKey` | 文字列 | はい | 英大文字、数字、`_` |
| `github` の `repo` | 文字列 | はい | `オーナー/リポジトリ` |
| `github` の `project` | オブジェクト | いいえ | GitHub Projects から日付を取るときだけ。下の表 |
| `gitlab` の `projectId` | 数か文字列 | はい | 数の ID か、`グループ/プロジェクト` |

`github` の `project`:

| 項目 | 型 | 必須 | デフォルト |
| --- | --- | --- | --- |
| `owner` | 文字列 | はい | - |
| `number` | 数 | はい | - |
| `startField` | 文字列 | いいえ | `Start date` |
| `dueField` | 文字列 | いいえ | `Target date` |

- 形は `package.json` の `contributes.configuration` の JSON Schema と、`src/config/` の検査の両方で確かめる。
- 形が違う案件は TreeView に出さず、どこが違うかを通知する。

## 環境変数

| 名前 | 必須 | 中身 |
| --- | --- | --- |
| `BACKLOG_URL` | Backlog を使うとき | 例: `https://example.backlog.com` |
| `BACKLOG_API_KEY` | Backlog を使うとき | API キー |
| `GITHUB_TOKEN` | GitHub を使うとき | トークン |
| `GITHUB_API_URL` | いいえ | デフォルトは `https://api.github.com` |
| `GITLAB_TOKEN` | GitLab を使うとき | トークン |
| `GITLAB_URL` | いいえ | デフォルトは `https://gitlab.com` |

URL の決まりは [security.md](security.md) にある。

## 共通のタスク(`Task`)

```ts
type Service = "backlog" | "github" | "gitlab";

interface Task {
  id: string;            // サービスとつなぎ先と番号で一意。例: "github:org/repo-a#12"
  service: Service;
  title: string;
  status: string;        // 元のサービスの言葉のまま
  closed: boolean;       // 完了しているか。並べ替えと色分けに使う
  assignee: string | null;
  start: string | null;  // YYYY-MM-DD
  due: string | null;    // YYYY-MM-DD
  url: string;           // https:// で始まる
  updatedAt: string;     // ISO 8601。差分の統合に使う
}
```

- 日付は、時刻を持たない `YYYY-MM-DD` にそろえる。時差で日付がずれないよう、元の値の日付の部分をそのまま使う。
- `start` が `due` より後の場合は、両方を残し、ガントでは `due` の1日だけの棒にする。

## 控え(`cache.json`)

保存先は `ExtensionContext.globalStorageUri` の中。

```ts
interface CacheFile {
  version: 1;
  sources: Record<string, SourceCache>; // キーは "backlog:PROJ_A" など、つなぎ先ごとに一意
}

interface SourceCache {
  fetchedAt: string;   // 最後に取得を始めた時刻(ISO 8601)
  complete: boolean;   // ページの上限に届かずに取りきれたか
  tasks: Task[];
}
```

- トークン、URL のクエリ、エラーの詳細は入れない。
- 書き込みは、一時ファイルに書いてから名前を変える。途中で止まっても、前の控えが壊れないようにする。
- `version` が違う控えは使わず、空から始める。

## 控えの統合の決まり

`core` の `merge(old, fetched, mode)` が行う。

| モード | 結果 |
| --- | --- |
| 差分(更新) | `old` に `fetched` を `id` で上書きする。`fetched` にないタスクは残す |
| 全部(取り直し) | `fetched` だけにする |

同じ `id` が `fetched` に2つある場合は、`updatedAt` が新しい方を使う。
