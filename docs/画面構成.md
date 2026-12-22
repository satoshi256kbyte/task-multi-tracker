# 画面の作り

画面が何を見せ、何ができるかは [`product-model/interfaces/`](../product-model/interfaces/) にある。
ここには、VS Code のどの部品で作るかだけを書く。

## 部品

| 製品モデルの場所 | VS Code の部品 | ID |
| --- | --- | --- |
| 入口 | アクティビティバーのビューコンテナー | `taskMultiTracker` |
| 案件の一覧(`project-tree`) | TreeView | `taskMultiTracker.projects` |
| 課題の画面(`task-board`) | WebviewPanel(案件ごとに1つ) | `taskMultiTracker.board` |
| 更新中の表示 | ステータスバーの項目 | - |

## TreeView

```text
▼ 案件A          ← 押すと、全サービスを混ぜた課題の画面
   ├ Backlog     ← 押すと、そのサービスだけの課題の画面
   ├ GitHub
   └ GitLab
▶ 案件B
```

- サービスの行は、案件のつなぎ先にあるサービスだけ出す。
- `settings.json` が変わったら、作り直す。

## コマンド

| コマンド | 表示名 | 置き場所 |
| --- | --- | --- |
| `taskMultiTracker.open` | 開く | TreeView の行を押したとき(コマンドパレットには出さない) |
| `taskMultiTracker.refresh` | Task Multi Tracker: 更新 | 案件の行の右のボタン、課題の画面の更新ボタン |
| `taskMultiTracker.refetchAll` | Task Multi Tracker: 全部取り直す | TreeView の上の「…」、コマンドパレット |

## Webview とのやり取り

やり取りは `postMessage` だけ。形は `src/core/messages.ts` に1つだけ書き、両方から使う。

拡張機能から Webview へ:

| 種類 | 中身 |
| --- | --- |
| `state` | 案件の名前、選んだサービス、タスク、最終更新、エラー、更新中か |

Webview から拡張機能へ:

| 種類 | 中身 | 拡張機能の確かめること |
| --- | --- | --- |
| `ready` | なし | - |
| `refresh` | なし | 更新中なら無視する |
| `openTask` | タスクの `id` | 控えにある `id` か。URL は控えから引き、Webview から受け取らない |

Webview から受け取った値は信用しない。知らない種類のメッセージは捨てる。

## 課題の画面

| 部分 | 中身 |
| --- | --- |
| 上の帯 | 案件の名前、サービスの印(Backlog、GitHub、GitLab)、ガントと一覧の切り替え、更新ボタン、最終更新 |
| エラー | 失敗したつなぎ先ごとに1行 |
| ガント | 左にタスクの名前、右に期間の棒。棒の色はサービスごと |
| 一覧 | タスク、サービス、状態、担当、開始日、期限 |

- 並び順は、完了していないものが先、その中で期限が近い順、期限がないものは最後。
- サービスの印と、ガントと一覧の切り替えは、Webview の中だけで行い、API は呼ばない。
- 色は VS Code のテーマの CSS 変数を使う。サービスの色だけ固定にし、文字だけでもサービスが分かるように印を付ける。
