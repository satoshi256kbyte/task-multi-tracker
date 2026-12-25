# Data Model: 案件ごとのトークンと、.vscode の設定

型の正本は [docs/データ構造.md](../../docs/データ構造.md)。保存するのは、控えの項目のキーと、確かめ済みの組だけ。

## 設定(`src/config/settings.ts`)

| 型 | 変更 | 中身 |
| --- | --- | --- |
| `Project` | `key?: string` を足す | 英大文字、数字、`_` の1〜32文字。案件どうしで重ならない。形が違えば案件ごと外し、`projects[1].key` の形で通知する(値は入れない) |
| `ResolvedSource` | `sourceId` を足し、`key` の意味を変える | `sourceId` は今の `<サービス>:<ホスト>/<パス>`。`key` は控えの項目のキー(`key` のある案件は `<案件のキー>@<sourceId>`、ない案件は `sourceId`) |
| `ConfigReader` | `inspect` の戻りに `workspaceValue` を使う | 型は今の `{ globalValue?, workspaceValue? }` のまま |
| `LoadedSettings` | 変更なし | `credentials` は足し合わせたあとの行。確かめの判定のため、ユーザーの設定だけの行も別に持つ(下の `userCredentials`) |

| 関数 | 入力 | 結果 |
| --- | --- | --- |
| `readSettings(config, trusted)` | 設定と、信頼しているか | `projects` と `members` は `workspaceValue` があればそれだけ(信頼していれば)、なければ `globalValue`。`credentials` は両方を足す |
| `readMembers(config, trusted)` | 同上 | 同じ読み分け。配列でなければ空の対応表と、場所だけの通知 |
| `mergeCredentials(user, workspace)` | 検査済みの行2つ | 同じ `urlPrefix` はワークスペースの行が勝つ。同じ場所の中で重なる行は、これまでどおり形の違いとして通知する |

`LoadedSettings` に足す項目: `userCredentials: CredentialRule[]`(ユーザーの設定だけの行。確かめの判定に使う)、
`userHosts: ReadonlySet<string>`(ユーザーの設定の `projects` の取得元のホスト。R-07 の 3)。

## トークン選び(`src/config/env.ts`)

```ts
type TokenLookup =
  | { kind: "token"; token: string; envName: string; baseEnvName: string }
  | { kind: "missing"; envNames: string[] }   // 探した名前の並び。値は持たない
  | { kind: "noRule" };
```

| 入力 | 探す名前の並び |
| --- | --- |
| 案件に `key = ACME`、元の名前 `GITHUB_TOKEN` | `[GITHUB_TOKEN_ACME, GITHUB_TOKEN]` |
| 案件に `key` なし | `[GITHUB_TOKEN]` |

値が空の文字列の名前は、ないものとして飛ばす。使うのは、並びの最初の値のある名前。`baseEnvName` は `_<キー>` を付ける前の名前。

## 確かめ(`src/core/destinations.ts`、新)

```ts
interface Destination { host: string; envName: string }   // 組。覚えるのも聞くのもこの形
```

| 関数 | 結果 |
| --- | --- |
| `destinationOf(source, lookup)` | `{ host, envName }`。`host` は `new URL(source.url).host` |
| `destinationKey(d)` | `<host>\|<envName>`。`workspaceState` に覚える文字列と、1回の更新の中の写しのキー |
| `needsConfirmation(source, lookup, settings)` | R-07 の規則。確かめが要るなら true。トークンがないときは false(送らないので) |
| `isDisplayable(d)` | `host` が253文字以下か |
| `confirmText(d)` | 「このフォルダーの設定は、環境変数 {名前} のトークンを {ホスト} に送ります。送りますか」 |
| `declinedNote(project, d, labels)` | 送らなかったことの通知。取得元の名前を並べる。値は入れない |

## 控え(`cache.json`、版 4 のまま)

| 項目 | 変更 |
| --- | --- |
| `sources` のキー | `key` のある案件の取得元は `<KEY>@<sourceId>`。形の検査(`PROJECTS_KEY`)が接頭辞を許す |
| 使われない項目 | 次の保存で、どの案件も使っていなければ消える(今の `usedKeys`)。画面には出さない |

## 確かめ済みの組(`workspaceState`)

| 項目 | 中身 |
| --- | --- |
| キー | `taskMultiTracker.confirmedDestinations` |
| 値 | `<host>\|<envName>` の文字列の配列。トークン、URL、パスを持たない |
| 追加 | 「送る」を選んだとき |
| 削除 | 作らない(組を設定から消せば、使われなくなる) |

## 更新の結果(`src/extension/refresh.ts`)

| 項目 | 変更 |
| --- | --- |
| `SourceErrorKind` | `declined`(送らなかった)を足す |
| `SourceError.envName` | `envNames: string[]` にする |
| `SourceOutcome` | `declined?: Destination` を足す(通知を組ごとにまとめるため) |
| `RefreshDeps` | `confirmDestination(d, labels)` を足す(`Promise<boolean>`)。更新ごとに作った写しを使う |
