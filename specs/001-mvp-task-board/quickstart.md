# Quickstart: 動作の確かめ方

実装後に、この機能が動くことを確かめる手順。コマンドの正本は [docs/品質.md](../../docs/品質.md#品質ゲート)。
外部のサービスには接続しない。偽の API は 127.0.0.1 で立てる。

## 前提

- Node.js 26、Corepack が使えること(版は `.tool-versions`)
- Linux では `xvfb-run` が使えること(E2E)

## 準備

```text
corepack enable
pnpm install --frozen-lockfile
```

## 確かめる

合否は終了コードで決める。

```text
pnpm run format:check && pnpm run lint && pnpm run typecheck
pnpm run test:coverage
pnpm run package
pnpm run test:e2e
```

## シナリオと確認の対応

E2E のテスト名は、シナリオの id にそろえる(docs/品質.md)。

| シナリオの id | 主な要件 | E2E で見ること |
| --- | --- | --- |
| `view-project-tasks/view-all-services-of-a-project` | FR-001、FR-013 | 3サービスの課題が並び順どおりに並び、最後に取った時刻が出る |
| `view-project-tasks/view-one-service-of-a-project` | FR-002 | サービスの課題だけが出て、印で他のサービスを足せる |
| `view-project-tasks/view-a-project-never-refreshed` | FR-003 | 偽の API への通信が0回で、更新を促す文が出る |
| `view-project-tasks/view-one-connection-of-a-project` | FR-019 | 取得元の課題だけが出て、「案件の全部を見る」で戻る |
| `view-project-tasks/view-a-project-without-connections` | FR-023、FR-014 | 取得元のない案件が一覧に出ず、案件名だけで通知される |
| `refresh-project-tasks/refresh-changed-tasks` | FR-004、FR-016、FR-018 | 変わった課題だけが入れ替わり、2回目の更新は受け付けない |
| `refresh-project-tasks/keep-tasks-when-a-service-fails` | FR-005、FR-015 | 失敗した取得元は前回のまま、他は新しくなり、期限切れが伝わる |
| `refresh-project-tasks/stop-before-all-changes-arrive` | FR-015、FR-016 | 上限で止まった取得元は取れた分だけ入り時刻が進まない。429 は前回のまま残り、時間をおいて押すよう伝わる |
| `refetch-all-tasks/refetch-every-task` | FR-006 | 元で消えた課題が画面から消える |
| `refetch-all-tasks/keep-tasks-when-a-refetch-fails` | FR-017 | 失敗した取得元の課題が消えず、理由と、もう一度選ぶことが伝わる |
| `refetch-all-tasks/refetch-in-several-rounds` | FR-017 | 1回目は「まだあります」、2回目で続きから取れ、最後に消えた課題が外れる |
| `switch-task-view/switch-between-gantt-and-list` | FR-007 | 通信0回で同じ課題が別の形で出る |
| `switch-task-view/hide-a-service` | FR-008 | 印を外すと隠れ、保存した課題は減らない |
| `open-original-task/open-a-task-in-its-service` | FR-009 | 題名を押しても画面が壊れず、通信しない。開いてよい URL の判定はユニットテストで見る |

## シナリオの外で確かめる守り

| 確認 | 層 | 要件、成功基準 |
| --- | --- | --- |
| 別のホストと `http://` へのリダイレクト、別のホストの次ページで、通信0回とトークンの送信0回 | ユニット(MSW)と E2E 1本 | FR-018、SC-007 |
| 控えにない `id`、`https://` でない場所、`@` 付き、ポート違い、大文字小文字違いで開く操作の数 | ユニット | FR-009、SC-008 |
| ワークスペースの設定で URL を書き換えても、通信0回 | E2E 1本 | FR-020、SC-009 |
| 失敗の通知、ログ、控えにトークンと URL が0件 | ユニット | FR-014、SC-006、SC-010 |

## 守りの検査

`markdownlint-cli2`、`pnpm exec pdd-kit lint`、gitleaks、actionlint、OSV-Scanner、CodeQL も通す。
実装が終わったら、PR の前に `pdd-verify` で製品モデルと実装を突き合わせる。
