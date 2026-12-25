# Data Model: 設定の画面

設定の形の正本は [docs/データ構造.md](../../docs/データ構造.md#設定settingsjson)。ここには、画面と拡張機能のあいだで持つ
下書きと、メッセージの形だけを書く。控え(`cache.json`)は変えない。トークンの値を持つ項目はない。

## 下書き(`SettingsDraft`)

画面の表の1行は、すべて文字列で持つ。設定の値(数値や入れ子)に変えるのは、保存の検査を通ったあとだけ。

| 型 | 項目 | 中身 |
| --- | --- | --- |
| `SettingsDraft` | `projects`、`credentials`、`members` | 3つの表の行の配列 |
| `ProjectRow` | `name`、`key`、`sources` | `key` は空文字なら「なし」。`sources` は `SourceRow` の配列 |
| `SourceRow` | `url`、`startField`、`dueField` | `startField` と `dueField` は空文字なら「なし」 |
| `CredentialRow` | `urlPrefix`、`service`、`tokenEnv` | `service` は空文字、`backlog`、`github`、`gitlab` のどれか。ほかの文字は検査で断る |
| `MemberRow` | `name`、`accounts` | `accounts` は文字列の配列 |

- `SettingsTarget` は `"global"` か `"workspace"`。ほかは受け付けない(FR-016)。
- 設定のファイルの値から下書きにするとき(`draftFromSettings`)、形の違う行は捨てない。文字列の項目はそのまま、
  文字列でない項目は `JSON.stringify` した文字列にして行に入れ、その行の場所と違いの種類を `loadIssues` に入れる(FR-025)。
  行がオブジェクトでないときは、項目が空の行にする。
- 形の違う行のうち、URL のクエリとユーザー情報(`user:pass@`)は、Webview へ渡す前に `***` に置き換える。
  この置き換えは、形の違う行だけ。形の合う行は、そのまま渡す。
- 値がない設定は、空の表にする。設定が配列でないときは、空の表にし、`shapeNotice` に設定の名前を入れる([research.md](research.md) の Q-2)。

## 検査の結果(`SettingsIssue`)

| 項目 | 型 | 中身 |
| --- | --- | --- |
| `path` | 文字列 | 項目の場所。`projects[1].sources[0]`、`credentials[0].tokenEnv`、`members[2].name` の形。添字は0から数える |
| `kind` | 下の表の id | 違いの種類 |

値、URL のクエリ、URL のユーザー情報は、`SettingsIssue` にも、そこから作る文にも入れない(FR-011)。

| `kind` | 起きるとき |
| --- | --- |
| `shape` | 行の形が違う(文字列でない項目など) |
| `name-length` | 案件か担当者の名前が、空か100文字を超える |
| `name-duplicate` | 案件か担当者の名前が、ほかの行と重なる(担当者の重なりは、保存だけで断る) |
| `key-format` | キーが、英大文字、数字、`_` の1〜32文字でない |
| `key-duplicate` | キーが、ほかの案件と重なる |
| `sources-empty` | 案件に取得元がない |
| `url-shape` | 取得元の URL が、`https://`(または 127.0.0.1 と localhost の `http://`)でない、ユーザー情報がある、サービスの形でない |
| `service-required` | サービスが空で、URL のホストがデフォルトにない |
| `service-unknown` | サービスが、3つのどれでもない |
| `prefix-format` | URL の頭が、`/` で終わる URL の形でない |
| `prefix-duplicate` | 同じ URL の頭が、同じ保存先にほかの行でもある |
| `env-format` | 環境変数の名前が、英大文字、数字、`_` だけでない |
| `accounts-empty` | 表記が1つもない |
| `account-blank` | 表記が、そろえると空になる |

## メッセージ

型は `src/core/settings-messages.ts` に1つだけ書く。Webview から届くものは、`parseSettingsMessage` が、知っている種類と形、
大きさの上限([research.md](research.md) R-06)だけ通し、ほかは `null` にして捨てる。

### Webview から拡張機能へ

| 種類 | 中身 | 拡張機能の確かめること |
| --- | --- | --- |
| `ready` | なし | - |
| `load` | `target` | `target` が `global` か `workspace`。`workspace` は、フォルダーを開いていて、信頼しているときだけ |
| `save` | `target`、`draft` | `target` は `load` と同じ。`draft` は形と大きさの上限、そのあと `validateDraft` |
| `draft` | `target`、`draft` | `save` と同じ形と上限。検査はしない。メモリだけに置く([research.md](research.md) R-05。Design Feedback 行2) |

環境変数の名前を受け取る種類はない。名前を含む知らないメッセージは、捨てる。

### 拡張機能から Webview へ

| 種類 | 中身 |
| --- | --- |
| `settings` | `target`、`targets`(選べる保存先と、選べない理由 `no-folder` か `untrusted`)、`draft`、`loadIssues`、`shapeNotice`、`presence`(名前 → 真偽値)、`presenceSkipped`、`other`(もう一方の保存先に案件、対応表、トークンの割り当てがあるか。3つの真偽値)、`oversize`(上限を超えて、表に出していない) |
| `saveResult` | `ok`、`issues`(`SettingsIssue` の配列)、`written`(書けた設定の名前。3つの部分集合)、`failed`(書き込みの失敗。真偽値) |

`failed` が true のときの文は、固定の文(「設定のファイルに書けませんでした」)で、例外の文は入れない。

## 状態の動き

| 状態 | 持つ場所 | 変わるとき |
| --- | --- | --- |
| 画面の下書き | Webview | 入力、行の足し引き、`settings` の受け取り |
| 保存していない変更の印 | Webview | 下書きが、最後に受け取った `draft` と違うとき(下書きと、読み込んだ設定を、同じ関数で並べて比べる) |
| 直近の下書き | 拡張機能(メモリ) | `draft` の受け取り。`save` が成功したら消す |
| 最後に送った保存先の中身 | 拡張機能(メモリ) | `settings` を送ったとき、保存が終わったとき |
| 初めての保存の通知を出した保存先 | 拡張機能(メモリ) | 通知を出したとき。パネルを閉じると忘れる |
| 保存中 | 拡張機能(メモリ) | 書き込みの前後。保存中の設定の変更の通知は無視する |

```mermaid
stateDiagram-v2
  [*] --> Clean: settings を受け取る
  Clean --> Dirty: 入力する
  Dirty --> Clean: 保存が成功する
  Dirty --> Dirty: 保存が断られる(理由を出す)
  Dirty --> Dirty: 外で変わる(「読み直す」を選ぶまで内容は残る)
  Dirty --> Clean: 読み直す、捨ててよい
  Clean --> Clean: 外で変わる(自動で読み直す)
  Dirty --> [*]: 閉じる(閉じたあとに知らせる)
```

## 検証の決まり(要件との対応)

| 決まり | 要件 |
| --- | --- |
| 案件の名前は1〜100文字で、重ならない。キーは 1〜32 文字の英大文字、数字、`_` で、重ならない | FR-003、FR-011 |
| 担当者の名前は1〜100文字。重なりは断る。表記は1つ以上で、そろえて空にならない | FR-005、FR-023 |
| `urlPrefix` の重なりは断る | FR-023 |
| 環境変数の名前は、英大文字、数字、`_` | FR-004 |
| 間違いが1つでもあれば、3つとも書かない | FR-010、FR-011 |
| 保存先は `global` と `workspace` だけ。`workspace` は条件つき | FR-008、FR-016 |
| 調べる環境変数の名前は、読み込んだ設定の名前と、`_<キー>` 付きだけで、200件まで | FR-014 |
