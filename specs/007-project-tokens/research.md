# Research: 案件ごとのトークンと、.vscode の設定

決まりの正本は [docs/データ構造.md](../../docs/データ構造.md) と [docs/セキュリティ.md](../../docs/セキュリティ.md)。ここには選んだ作り方だけを書く。

## R-01: ワークスペースの設定の読み方

- **Decision**: `getConfiguration("taskMultiTracker").inspect(name)` の `workspaceValue` を使う。`workspaceFolderValue` は使わない。
  単一フォルダーでは `.vscode/settings.json` が `workspaceValue`、マルチルートでは `.code-workspace` が `workspaceValue` になる(FR-009)。
- **Rationale**: フォルダーごとの値を読まなければ、マルチルートでフォルダーの設定が混ざらない。
  `ConfigReader` は `inspect` だけを持つ形のままで、`workspaceValue` を足せばよい。
- **Alternatives**: `get()` の合成値(ユーザーの設定との重なりを自分で見分けられない)、`workspaceFolderValue` も読む(FR-009 に反する)。

## R-02: 制限モード

- **Decision**: `package.json` の `capabilities.untrustedWorkspaces` を、`supported` が `limited`、
  `restrictedConfigurations` が3つの設定、の形にする。
  それに加えて、`readSettings` と `readMembers` には「信頼しているか」を引数で渡し、信頼していなければ `workspaceValue` を無視する(`vscode.workspace.isTrusted`)。
- **Rationale**: VS Code の仕組みに任せ、拡張機能の側でも同じ判定を持てば、仕組みが効かない場合も安全側に倒れる。
  引数にするので、ユニットで両方を確かめられ、製品のコードにテスト用の分岐は入らない。
- **Alternatives**: VS Code だけに任せる(効かない場合に気づけない)。

## R-03: 信頼とワークスペースの設定の変化

- **Decision**: `onDidGrantWorkspaceTrust` と、既存の `onDidChangeConfiguration`(`taskMultiTracker` 全体)で `loadSettings()` を呼び、案件の一覧を作り直す(FR-011)。
  ワークスペースの設定が変わっても、実行中の更新は始めた時点の設定で最後まで行う(`runRefresh` が最初に `getSettings()` を一度だけ読む今の作りのまま。clarify 2 の Q2)。
- **Rationale**: 今の `runRefresh` と `runRefetchAll` は、設定を最初に1回だけ読むので、作りを変えずに決まりを満たせる。

## R-04: 控えのキーと取得元の同一性

- **Decision**: `ResolvedSource` に `sourceId`(今の `<サービス>:<ホスト>/<パス>`)を足し、`key` を控えの項目のキー
  (`key` のある案件は `<案件のキー>@<sourceId>`、ない案件は `sourceId`)にする。案件の中の重なりの除去、`credentials` の合致は `sourceId` と `url` で行う。
- **Rationale**: 更新、全部取り直し、画面の状態、エラー、コメント、`reviewFailed` の7か所以上が `source.key` で引いている。
  `key` を控えのキーにすれば、これらの呼び出しは変えずに、案件ごとに分かれる。`sourceId` を足すだけで済む。
- **Alternatives**: すべての呼び出しに案件を渡して `cacheKeyOf(project, source)` を呼ぶ(変更が広い)。
- **注意**: `src/storage/cache.ts` の `PROJECTS_KEY`(GitHub Projects の続きの位置の検査)は、先頭の `github:` を前提にしている。
  先頭に `<KEY>@` が付いても合うように直す(キーは英大文字、数字、`_` で、`@` を含まない)。控えの版は上げない(clarify 1)。
  使われなくなった項目は、今の `saveCache` の `usedKeys` が消す(docs の決めどおり)。

## R-05: 環境変数の選び方

- **Decision**: `lookupToken(source, rules, projectKey, env)` が、探す名前の並び(`key` ありなら `[base_KEY, base]`、なしなら `[base]`)を作り、
  値が空でない最初のものを使う。1つもなければ、探した名前の並びを持つ `missing` を返す。値は名前の並びに持たない。
  通知の文は、名前を「A と B」の形で出す。`SourceError.envName` は `envNames`(配列)にする。
- **Rationale**: 空の文字列はないものとして扱う決め(DF-1)を、今の `token === ""` の判定の延長で満たせる。
  `_<キー>` 付きの名前は、元の名前から作るだけなので、送り先は `credentials` とデフォルトだけで決まる(FR-003)。
- **影響**: `SourceError.envName` を使う `commands.ts`、`view-state.ts`、`messages.ts` の型と、Webview のエラー行の文を直す。

## R-06: 制限モードの E2E

- **Decision**: `test/e2e/settings.json` は `security.workspace.trust.enabled: false` のまま、既存の E2E を守る。
  制限モードと信頼のシナリオ(`ignore-projects-of-an-untrusted-folder`)だけは、信頼を有効にした別の起動設定と、
  案件を書いた `.vscode/settings.json` を持つ小さなフォルダーで動かす。起動は `test/e2e/run.mjs` が組む。
- **Rationale**: いま信頼は無効なので、制限モードを E2E で再現するには、起動の設定を分ける必要がある。
  信頼の有無の切り替えは、ExTester で「このフォルダーを信頼する」の操作ができるかを、実装の最初に確かめる。
- **Fallback**: 操作できなければ、`workspaceValue` の読み分けはユニットで確かめ、E2E は信頼を有効にした起動で制限モードを確かめるところまでにして、信頼したあとの切り替えは手動の確認(quickstart)に回す。

## R-07: 確かめが要る組の判定

- **Decision**: 組は `{ host, envName }`。`host` は `new URL(source.url).host`(ポート付き、punycode 化済み)、`envName` は実際に送る名前。
  確かめが要るのは、送るトークンがあり(値が空でない)、かつ、その組の「元の名前」(`_<キー>` を外した名前)と `host` の組が、
  次の **利用者が選んだ送り先** のどれにも当てはまらないときである。
  1. ユーザーの設定の `credentials` の行が `url` に合い、その `tokenEnv` が元の名前と同じ
  2. 固定のホストのデフォルト(`github.com` の `GITHUB_TOKEN`、`gitlab.com` の `GITLAB_TOKEN`)
  3. ワイルドカードのデフォルト(`*.backlog.com`、`*.backlog.jp` の `BACKLOG_API_KEY`)で、そのホストがユーザーの設定の `projects` の取得元にもあるもの
  聞くことと覚えることは、実際の名前で行う。
- **Rationale**: 「同じホストにだけ送る」(FR-003)ので、元の名前の組が利用者の選んだ送り先なら、その `_<キー>` 付きは新しい送り先ではない。
  ワイルドカードのデフォルトは、ホストが任意なので、ワークスペースの `projects` だけが決めたホストは、利用者が選んだ送り先ではない(US4-8)。
  `key` が変わると実際の名前が変わるので、覚えた組と一致せず、また聞く(FR-013)。
- **未決**: (a) 3 の読み方(ワイルドカードのデフォルトは、ユーザーの `projects` にあるホストだけ聞かない)、
  (b) 元の名前が選んだ送り先なら `_<キー>` 付きは聞かない、の2点は spec が明記していない。推奨で決め、questions に記す。
- **Alternatives**: ワイルドカードのデフォルトの合致をすべて既知とする(US4-8 に反する)。`_<キー>` 付きの組もすべて新しい組として聞く
  (利用者の設定だけで決まる送り先まで、案件のキーを足すたびに聞かれる)。

## R-08: 1回の更新で聞く回数と「送らない」の通知

- **Decision**: 更新(または全部取り直し)の始めに、組から答えへの写し(`Map`)を作る。取得元ごとに、トークンを選んだあと、
  確かめが要る組なら、写しにあればその答えを使い、なければダイアログを出して写しに入れる。「送らない」と、閉じる、253文字超の場合は、
  取得元の結果を `failed`(種類は `declined`)とし、結果に組を持たせる。`notificationsFor` と `notificationsForRefetch` は、
  同じ組の結果を1つにまとめ、取得元の名前を並べて1回だけ通知する(clarify 2 の Q1)。
- **Rationale**: 取得元は1つずつ順に処理するので、同時に2つのダイアログは出ない。写しは更新の間だけ持ち、覚えるのは「送る」だけ。
- **Alternatives**: 確かめを更新の前に全取得元分まとめて行う(更新の流れが2段になる)。

## R-09: ダイアログと `workspaceState`

- **Decision**: `vscode.window.showWarningMessage(文, { modal: true }, "送る", "送らない")`。返事が `"送る"` のときだけ覚える。
  `undefined`(閉じる)と「送らない」は同じ扱い。覚える先は `context.workspaceState` の `taskMultiTracker.confirmedDestinations`(文字列の配列。`<host>|<envName>`)。
  フォルダーを開いていないとき(ワークスペースの設定がないとき)は、ワークスペースの設定が理由の組がなく、確かめは起きない。
- **Rationale**: `workspaceState` はフォルダーごとに分かれるので、別のフォルダーではまた聞く(clarify 1 の Q2)。トークンの値は持たない。

## R-10: 設定の通知の安全

- **Decision**: 新しい検査の通知(`key` の形、`key` の重なり)は、案件名と項目の名前(`projects[1].key`)だけで作る。値を入れない(FR-015)。
  `key` の形が違う案件は、案件ごと外して通知する(spec の Edge Cases)。
- **Rationale**: 今の `parseSettings` と同じ作りで、`name` の検査の隣に足せる。

## R-11: README

- **Decision**: 「案件の設定」の「ワークスペースに書いても使われません」を直す。書き方は、書ける場所、`projects` と `members` の読み分け、
  `credentials` の足し合わせ、制限モード、新しい送り先の確かめ、`_<キー>` 付きの環境変数の順で、利用者の言葉で書く(FR-016)。
  ビルドの手順や内部の判定の細かい書き方は入れない(README は利用者目線)。
