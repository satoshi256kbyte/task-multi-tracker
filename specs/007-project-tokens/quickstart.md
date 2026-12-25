# Quickstart: 動作の確かめ方

コマンドの正本は [docs/品質.md](../../docs/品質.md#品質ゲート)。準備と手順は
[001 の quickstart](../001-mvp-task-board/quickstart.md) と同じ。偽の API は 127.0.0.1 で立て、外部には接続しない。
合否は終了コードで決める。

```text
pnpm run format:check && pnpm run lint && pnpm run typecheck
pnpm run test:coverage
pnpm run package
pnpm run test:e2e
```

## 確認の対応

| シナリオの id | 主な要件 | E2E で見ること |
| --- | --- | --- |
| `refresh-project-tasks/refresh-with-a-project-token` | FR-001〜FR-005 | 偽の API が受けたトークンが、キーなしの案件は共通、`ACME` の案件は `_ACME`。`_ACME` がなければ共通。両方なければ探した2つの名前だけを通知し、通信0回。同じ取得元を2つの案件に入れても課題が混ざらない |
| `refresh-project-tasks/confirm-a-new-token-destination` | FR-012〜FR-014 | ワークスペースの新しい組でダイアログの文(値なし)。「送る」で取り、次の更新では聞かない。「送らない」と閉じるで通信0回、通知は組ごとに1回。同じ組を使う3つの取得元で聞くのは1回。ワークスペースの `projects` の新しいホストでも聞く |
| `view-project-tasks/view-projects-of-a-folder` | FR-006〜FR-009、FR-011 | ワークスペースの案件だけが並ぶ。なければユーザーの案件。`credentials` の足し合わせと優先順位。マルチルートでは `.code-workspace` だけ |
| `view-project-tasks/ignore-projects-of-an-untrusted-folder` | FR-010、FR-011 | 制限モードでユーザーの案件だけが並び、通信0回。信頼するとワークスペースの案件に切り替わる |

ユニットとプロパティで、FR-001 のトークン選び(空の値を含む)、FR-007 と FR-008 の読み分けと足し合わせ、FR-012 と FR-013 の組の判定、
FR-005 の控えのキー、FR-015 の通知に値が入らないことを確かめる。制限モードの E2E は、信頼を有効にした起動で動かす(research R-06)。

## 手動で確かめること

1. 実際の VS Code で、案件を書いたフォルダーを「制限モード」で開き、案件の一覧にユーザーの設定の案件だけが並ぶ。
   「このフォルダーを信頼する」を押すと、フォルダーの案件に切り替わる(E2E で操作できなければ、ここで確かめる)。
2. 本物の GitHub、GitLab、Backlog には、トークンを送る確認をしない。偽の API だけで確かめる。
