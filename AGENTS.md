# エージェント向けの決まり

## 文書の置き場所と優先順位

| 見る場所 | 中身 | 変える人 |
| --- | --- | --- |
| `.specify/memory/constitution.md` | 守る決まり | 人(PRで変える) |
| `docs/` | 全体の話(目的、構成、データの形) | 人 |
| `specs/<機能>/` | 1つの機能の仕様、計画、タスク | Spec Kit |
| `README.md` | 使う人向けの説明 | 人 |
| `CONTRIBUTING.md` | 開発する人向けの説明 | 人 |

- 文書どうしが食い違ったら、`constitution`、`docs/`、`specs/` の順で優先する。
- 同じ内容を2か所に書かない。`specs/` には、`docs/` へのリンクを書く。
- 機能を足したときは、全体に関わる変更だけを `docs/` に反映する。
- `constitution` に反する変更は、先に `constitution` を PR で変えてから行う。

## 進め方

- 進め方と品質ゲートは、`CONTRIBUTING.md` に従う。
- 変更は作業ブランチで行い、PR で取り込む。main へ直接 push しない。
- Markdown は、コミットの前に markdownlint-cli2 を通す。
