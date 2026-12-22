# エージェント向けの決まり

## 文書の置き場所と優先順位

| 見る場所 | 中身 | 変える人 |
| --- | --- | --- |
| `.specify/memory/constitution.md` | 守る決まり | 人(PRで変える) |
| `product-model/` | 製品が何をするか(誰が、どこで、何を、どの決まりで) | 人(pdd-kit のスキルで案を作る) |
| `docs/` | どう作るか(技術スタック、構成、データの形、API、画面の部品、品質) | 人 |
| `specs/<機能>/` | 1つの機能の仕様、計画、タスク | Spec Kit |
| `README.md` | 使う人向けの説明 | 人 |
| `CONTRIBUTING.md` | 開発する人向けの説明 | 人 |

- 文書どうしが食い違ったら、`constitution`、`product-model/`、`docs/`、`specs/` の順で優先する。
- 同じ内容を2か所に書かない。`specs/` には、`product-model/` と `docs/` へのリンクを書く。
- `product-model/` には技術の話(ファイル、フレームワーク、API)を書かない。技術の話は `docs/` に書く。
- 機能を足したときは、製品の振る舞いの変更を `product-model/` に、全体に関わる作りの変更を `docs/` に反映する。
- 実装中に `product-model/` を書き換えない。食い違いを見つけたら止めて、人に聞く。

## Spec Kit から基本設計書へのフィードバック

`/speckit.clarify`、`/speckit.plan`、`/speckit.checklist`、`/speckit.analyze` で、基本設計書や製品モデルを
変えるべき内容が出たら、次のとおりにする。

| 変える先 | やり方 | PR |
| --- | --- | --- |
| `docs/` | その場で直す | 機能の PR に入れる |
| `product-model/` | `/pdd-ideate` で案を作り、人が承認してから直す | 機能の PR に入れる |
| `constitution` | 機能の作業を止め、先に変える | 別の PR を先にマージする |

- 出た内容は、`plan.md` の「Design Feedback」の表に、変える先、節、中身、状態を書く。
- `/speckit.tasks` の前に、表の状態がすべて `applied` か `merged` になっていることを確かめる。
- 決めたことを `specs/` だけに書いて終わらせない。`specs/` から `docs/` へはリンクで指す。
- 直したあとは、`/speckit.analyze` をもう一度動かす。
- `constitution` に反する変更は、先に `constitution` を PR で変えてから行う。

## 進め方

- 進め方と品質ゲートは、`CONTRIBUTING.md` に従う。
- 変更は作業ブランチで行い、PR で取り込む。main へ直接 push しない。
- Markdown は、コミットの前に markdownlint-cli2 を通す。`product-model/` を変えたら `pdd-kit lint` も通す。
- 機能の実装が終わったら、PR を出す前に `pdd-verify` で製品モデルと実装を突き合わせる。
