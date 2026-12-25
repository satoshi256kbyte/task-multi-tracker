# 基本設計書

この製品を「どう作るか」を書く。製品が「何をするか」は [`product-model/`](../product-model/README.md) に書き、
ここには書かない。

## 文書の一覧

| 文書 | 中身 |
| --- | --- |
| [プロダクト概要.md](プロダクト概要.md) | 製品が何か、何のためか、できないこと |
| [技術スタック.md](技術スタック.md) | 技術スタックと版、選んだ理由 |
| [全体構成.md](全体構成.md) | 全体の構成、モジュールの分け方、処理の流れ |
| [データ構造.md](データ構造.md) | 設定、共通のタスク、控えのファイルの形 |
| [外部API.md](外部API.md) | Backlog、GitHub、GitLab の API の使い方と変換 |
| [画面構成.md](画面構成.md) | VS Code の部品、コマンド、Webview とのやり取り |
| [セキュリティ.md](セキュリティ.md) | トークンの扱い、通信先の制限、Webview の守り |
| [品質.md](品質.md) | テストと品質ゲート、文書と実装の整合性の確かめ方 |

## 文書どうしの関係

```mermaid
flowchart LR
  C[constitution<br/>守る決まり] --> PM[product-model<br/>何をするか]
  C --> D[docs<br/>どう作るか]
  PM --> S[specs<br/>機能ごとの仕様]
  D --> S
  S --> I[実装とテスト]
  C -. speckit.analyze .-> S
```

- 食い違ったときの優先の順番は、[AGENTS.md](../AGENTS.md) に従う。
- `specs/` の仕様は、ここと `product-model/` の内容を写さず、リンクで指す。
