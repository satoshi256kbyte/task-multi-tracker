# Contract: Webview とのメッセージの差分

001 の [webview-messages.md](../../001-mvp-task-board/contracts/webview-messages.md) に、次を足す。

| 項目 | 内容 | 要件 |
| --- | --- | --- |
| `state` のタスク | `kind` を持つ。`url` は含めない | FR-001、FR-013 |
| 一覧の種類 | 「課題」「PR」「MR」の文字。状態 `merged` は「マージ済み」 | FR-008 |
| ガントの案内 | 見せている範囲(サービスの印を反映)の PR と MR の数 n。0件なら出さない | FR-010 |
| 未知の状態 | 「不明」の固定の文字で出す | FR-005 |

- Webview から拡張機能へのメッセージは増やさない。種類の絞り込みは付けない。
- 文字はすべて `textContent` で入れる(FR-012)。
