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

| 変える先 | やり方 |
| --- | --- |
| `docs/` | 設計の PR で直す |
| `product-model/` | `/pdd-ideate` で案を作り、人が承認してから、設計の PR で直す |
| `constitution` | 機能の作業を止め、設計の PR を先にマージする |

設計の PR は、機能の PR と分ける。並列で進む機能の PR どうしが、同じ基本設計書をぶつけ合わないようにするため。

- 設計の PR は、main から切ったブランチ(`design/<中身>`)で出す。機能のブランチから切らない。
- 1つの設計の PR には、1つの話だけを入れる。別の機能の話を混ぜない。
- 機能の PR の本文に `Depends on #<設計の PR の番号>` を書き、設計の PR の本文に、元の機能の PR の番号を書く。
- 出た内容は、`plan.md` の「Design Feedback」の表に、変える先、節、中身、設計の PR の番号、状態を書く。
- `/speckit.tasks` の前に、表のすべての行に設計の PR があることを確かめる。
- 機能の PR は、表の設計の PR がすべてマージされてからマージする。マージされたら、機能のブランチを main に追いつかせる。
- 2つの機能から同じ節への変更が出たら、先に出た設計の PR にまとめ、後の機能はその PR に依存させる。
- 決めたことを `specs/` だけに書いて終わらせない。`specs/` から `docs/` へはリンクで指す。
- 設計の PR がマージされたら、`/speckit.analyze` をもう一度動かす。
- `constitution` に反する変更は、先に `constitution` を PR で変えてから行う。

## 進め方

- 進め方と品質ゲートは、`CONTRIBUTING.md` に従う。
- 変更は作業ブランチで行い、PR で取り込む。main へ直接 push しない。
- Markdown は、コミットの前に markdownlint-cli2 を通す。`product-model/` を変えたら `pdd-kit lint` も通す。
- 機能の実装が終わったら、PR を出す前に `pdd-verify` で製品モデルと実装を突き合わせる。
