# 全体の構成

## 構成

```mermaid
flowchart LR
  subgraph VSCode[VS Code]
    subgraph Host[拡張機能ホスト]
      EXT[extension<br/>部品とコマンド]
      CORE[core<br/>そろえる、混ぜる、並べる]
      AD[adapters<br/>3サービスの API]
      ST[storage<br/>控えのファイル]
      CFG[config<br/>設定と環境変数]
    end
    WV[webview<br/>ガントと一覧]
  end
  ENV[(環境変数)] --> CFG
  SET[(settings.json)] --> CFG
  EXT --> CORE
  EXT --> AD
  EXT --> ST
  EXT --> CFG
  AD --> CORE
  EXT <-- postMessage --> WV
  AD --> B[Backlog API]
  AD --> G[GitHub API]
  AD --> L[GitLab API]
  ST --> F[(globalStorage<br/>cache.json)]
```

サーバーとデータベースは置かない。外へ出る通信は、3サービスの API だけ。

## モジュール

| フォルダ | 役目 | VS Code への依存 | テスト |
| --- | --- | --- | --- |
| `src/core/` | 共通のタスクの形、控えの統合、並べ替え、ガントの位置の計算 | なし | ユニット、プロパティ、ミューテーション |
| `src/adapters/` | 各サービスの API を呼び、共通のタスクに変える | なし | ユニット(MSW で API を差し替え) |
| `src/config/` | 環境変数と `settings.json` を読み、形を確かめる | `settings.json` の読み取りだけ | ユニット |
| `src/storage/` | 控えのファイルを読み書きする | なし(保存先のパスを受け取る) | ユニット |
| `src/extension/` | TreeView、Webview、ステータスバー、コマンドをつなぐ | あり | E2E |
| `src/webview/` | Webview の中で動く画面 | なし(ブラウザで動く) | ユニット(jsdom)、E2E |

- 依存の向きは、`extension` から他へだけにする。`core` は他のどれにも依存しない。
- `core` と `adapters` は VS Code の API を使わない。だから Vitest だけで確かめられる。
- ビルドは、拡張機能側(`dist/extension.js`、Node.js 向け)と、Webview 側(`dist/webview.js`、ブラウザ向け)の2つ。

## 処理の流れ

### 起動

1. 拡張機能が起動したら、控えのファイルを読む。ファイルがない、壊れている、版が違う場合は、空の控えから始める。
2. `settings.json` の案件を読み、TreeView に出す。
3. API は呼ばない。

### 案件の課題を見る

```mermaid
sequenceDiagram
  actor U as 利用者
  participant T as TreeView
  participant E as extension
  participant W as Webview
  U->>T: 案件かサービスを選ぶ
  T->>E: taskMultiTracker.open(案件, サービス)
  E->>W: パネルを開く(開いていれば前に出す)
  W->>E: ready
  E->>W: 控えのタスク、最終更新、エラー
  W->>W: 並べ替えて描く
```

### 更新

```mermaid
sequenceDiagram
  actor U as 利用者
  participant E as extension
  participant A as adapters
  participant S as storage
  participant W as Webview
  U->>E: 更新を押す
  E->>E: 更新中にする(ボタンを止める)
  loop つなぎ先ごとに順番に
    E->>A: 前回の時刻以降を取る
    alt 成功
      A-->>E: 共通のタスク
      E->>E: 控えに統合する(core)
    else 失敗
      A-->>E: エラー(認証、通信、上限)
      E->>E: そのつなぎ先は前回のまま
    end
  end
  E->>S: 控えを保存する
  E->>W: 新しいタスクとエラー
  E->>E: 更新中を解く
```

- つなぎ先は1つずつ順番に呼ぶ。同時には呼ばない。
- 更新中にもう一度押されても、2回目は受け付けない。
- 「前回の時刻」は、そのつなぎ先の取得を始めた時刻にする。取得中に変わった課題を落とさないため。

### 全部取り直す

更新と同じ流れで、前回の時刻を使わずに全部を取る。取れたつなぎ先は、控えを丸ごと置き換える。
取れなかったつなぎ先は、前回のまま残す。

## エラーの扱い

| 起きたこと | 画面に出すこと | 控え |
| --- | --- | --- |
| 環境変数がない | どの環境変数がないか | そのつなぎ先は前回のまま |
| 401、403 | トークンの期限切れか権限不足 | 前回のまま |
| 404 | つなぎ先が見つからない(設定の間違い) | 前回のまま |
| 429 | 呼び出しの上限。時間をおいて押すこと | 前回のまま |
| その他の失敗、通信の失敗 | 取得に失敗したこと | 前回のまま |
| ページの上限に届いた | 取りきれていないこと | 取れた分を統合する |

エラーの文には、URL とトークンを入れない。詳しくは [security.md](security.md)。
