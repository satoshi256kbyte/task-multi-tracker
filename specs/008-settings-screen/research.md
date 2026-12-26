# Research: 設定の画面

NEEDS CLARIFICATION はなし。docs/ がすでに決めていない隙間と、質問の推奨で決めたことだけを書く。

## R-01 画面の入口を分ける

- Decision: 設定の画面は、別の入口(`src/webview/settings.ts` → `dist/settings.js`)と別の HTML(`webview/settings.html`)にする。
  課題の画面の `main.ts` と `index.html` には手を入れない。CSP、`localResourceRoots`、送り元の確認(`origin.ts`)は同じ関数を使う。
- Rationale: 課題の画面のコード(ガント、札、絞り込み)を設定の画面に読み込まず、逆も同じにできる。docs の「ビルドは2つ」が3つに
  なるので、Design Feedback 行3に書いた。
- Alternatives: 1つの `webview.js` が、HTML の印で画面を切り替える案は、無関係なコードが両方に入るので採らない。

## R-02 検査を1か所にする

- Decision: `src/config/settings-draft.ts` の `validateDraft(draft)` が、保存の検査をすべて行う。中で、読むときと同じ関数
  (`parseSource`、`parseCredentialRule` を export する)を使う。結果は「項目の場所と違いの種類」の配列で、値は含めない。
  違いの種類は固定の id([data-model.md](data-model.md))にし、文は Webview が固定の表から作る。
- Rationale: 読むときと保存のときで検査がずれると、保存できたのに読むと消える設定ができる(SC-002 の逆)。
  同じ部品を使い、プロパティで「保存を通る設定は読んだときに消えない」を確かめる(品質.md への追加は Design Feedback 行4)。
- 保存だけ厳しい点: `members` の `name` の重なり(Clarifications、FR-023)。ほかは、読むときに「その行を使わない」ものを、
  保存では「断る」に変えるだけで、基準は同じ。
- Alternatives: 保存のための検査を新しく書く案は、基準が二重になるので採らない。

## R-03 画面側では検査しない

- Decision: Webview は検査せず、保存を押すと拡張機能へ送り、返ってきた理由を項目の横に出す。入力欄には `maxlength` などの
  HTML の属性も付けない(拡張機能の検査と食い違うため)。
- Rationale: FR-012 は、画面側の検査を任意の早い知らせとし、拡張機能の検査を必須にしている。保存の押下から結果までは
  同じ拡張機能のプロセス内のやり取りで、早さの差はない。検査を2か所に持たないほうが、ずれない(YAGNI)。
- Alternatives: `settings-draft.ts` を Webview にも入れる案は、`settings.ts` の検査を丸ごと Webview の bundle に入れるので採らない。

## R-04 外での変更と、自分の保存の見分け

- Decision: `SettingsController` が、最後に画面へ送った(または保存した)保存先の中身を、並びを保った JSON の文字列で覚える。
  `onDidChangeConfiguration` のたびに、その保存先を読み直して比べ、同じなら何も送らない。保存の途中の変更の通知は
  `saving` の間は無視し、書き終えたあとに1回比べる。違えば `settings` を、画面の問い合わせとは関係なく送る。
- Webview は、自分が `ready`、`load`、`save` を送ったあとの最初の `settings` を、問い合わせへの答えとして使う。
  それ以外の `settings` は、外での変更として扱い、保存していない変更がなければ反映し、あれば「設定が外で変わりました」と
  出して、選ぶまで入れた内容を消さない(FR-020)。
- Rationale: `settings` に「理由」の項目を足さず、docs の形のまま作れる。保存の通知で「外で変わりました」が出ない
  (FR-020 の最後の文、US6-4)ことは、同じ内容かどうかの比べで決まる。
- Alternatives: 保存の前後で通知の数を数える案は、VS Code が通知をまとめるかどうかに依存するので採らない。

## R-05 閉じたあとの下書き

- Decision: Webview は、編集のたびに(デバウンスなしで、変更の印がついている間)`draft` を送る。拡張機能は、直近の下書きを
  メモリだけに持つ。パネルが閉じられたとき、下書きが保存済みの中身と違えば、「保存していない設定の変更がありました」と
  通知し、「開き直す」を選ぶと、下書きでパネルを開く。通知を閉じるか、拡張機能が止まれば、下書きは捨てる。
- Rationale: WebviewPanel は閉じるのを止められず、`onDidDispose` のときには Webview の中身を読めない(docs/画面構成.md の
  「閉じたとき」)。`vscode.setState` は閉じると消える。拡張機能が受け取るしかない。
- セキュリティ: 下書きには URL が入る。ログ、控え、設定、エラーの文に入れない。受け取る大きさに上限を置く(R-06)。
  トークンの値を入れる欄はないので、下書きにトークンはない。docs にない新しい種類なので、Design Feedback 行2に書いた。
- Alternatives: 閉じたあとに何もしない案は、FR-019 に反するので採らない。

## R-06 受け取る値の上限(質問 Q-1 の推奨)

- Decision: `save` と `draft` の1つのメッセージで、各表は1,000行まで、取得元と表記は1行あたり1,000個まで、文字列は
  1つ4,096文字まで。超えたメッセージは、知らない種類と同じく捨てる。
- Rationale: docs に上限がなく、画面から届く値は信用しないため(FR-012)。個人用で数十行の想定なので、普通の使い方では届かない。
  設定のファイルを手で書いて上限を超えた場合は、画面に出さず、「画面で扱える大きさを超えています」の1行を出す。
- Alternatives: 上限なしは、巨大な値でメモリを使うので採らない。

## R-07 007 との境目

- Decision: 007-project-tokens は main に入っている。この機能が足すのは、保存先ごとの設定の書き込み(`update` の
  `Global` と `Workspace`)と、その検査と、画面だけである。次は 007 の実装がすでにあるので、入れ直さず、使う。
  - `src/config/settings.ts` の `readSettings(config, trusted)`: `inspect()` の `workspaceValue` を、信頼したフォルダーだけで読む。
    `projects` はワークスペースの値があればそれだけ、`credentials` は `mergeCredentials` で足し合わせる。
  - `key` の検査(`PROJECT_KEY`、英大文字、数字、`_` の1〜32文字、案件どうしで重ならない)と、`_<キー>` 付きの環境変数の探し方
    (`src/config/env.ts` の `lookupToken`)。
  - `package.json` の `scope: window` と `capabilities.untrustedWorkspaces.restrictedConfigurations`(`projects`、`credentials`、`members`)。
  - 新しい送り先の確認: `src/core/destinations.ts` の `needsConfirmation` と、`src/extension/confirm.ts` の記録(`<host>|<envName>` だけ)。
- 保存の検査(`settings-draft.ts`)は、`settings.ts` の検査を使う。`PROJECT_KEY` は今は `settings.ts` の中だけの定数なので、
  export して使う(検査を2か所に持たない。FR-012)。読む処理の動きは変えない。
- 「このフォルダー」に保存すると案件の一覧が変わること(US4-1)は、`readSettings` が `workspaceValue` を読むので、満たされる。
- この機能は、新しい送り先の記録を作らず、更新しない(FR-024)。保存したあとの最初の更新で、`needsConfirmation` が確認を出す。
- Alternatives: この機能が読み取りを作り直す案は、007 の実装と二重になるので採らない。

## R-08 環境変数の調べ方

- Decision: `src/config/env.ts` に `hasValue(name, env)` を足す(`process.env` を読む唯一の場所のまま)。調べる名前は、
  `core/token-names.ts` の `tokenEnvNames(credentials, projects)`(割り当ての `tokenEnv`、と、キーのある案件ごとの
  `<tokenEnv>_<キー>`)だけ。入力は、拡張機能が直近に読み込んだ(または保存した)設定。Webview から名前は受け取らない。
- Rationale: Clarifications Q3 の A(編集中の名前は調べない)と、docs/セキュリティ.md「環境変数の名前」。受け取る名前がなければ、
  範囲の外の名前を調べようがない。US3-5(`AWS_SECRET_ACCESS_KEY` の問い合わせ)は、知らない種類のメッセージを捨てる処理
  (`parseSettingsMessage` が `null` を返す)で満たす。何も返さず、`process.env` も読まない。
- 200件: `tokenEnvNames` が200件を超えたら、1つも調べず、`presenceSkipped: true` を送る(FR-014)。画面には
  「名前が多いため、値があるかは調べていません」と1行出す。
- 値は `hasValue` の中だけで見て、`env[name] !== undefined && env[name] !== ""` の真偽値にして返す。値を変数に残さず、
  例外の文にも入れない。

## R-09 書き込み

- Decision: `WorkspaceConfiguration.update(名前, 値, target)` を、`projects`、`credentials`、`members` の順に1つずつ `await` する。
  値は、行ごとに、入れられた文字列をそのまま(`key`、`service`、`startField`、`dueField` が空なら項目ごと省く)。
  取得元は、`startField` と `dueField` がともに空なら URL の文字列、どちらかがあればオブジェクト。URL は書き換えない
  (読むときに外す `/issues` などを、保存で外さない。利用者が書いたとおりに残す。US1-3)。
  中身が空の設定は `undefined` を書く(消す)。
- 途中で失敗したら、そこで止め、書けた設定の名前を `saveResult` に入れる(FR-022)。巻き戻しはしない(利用者の設定を
  もう一度書くと、別の外での変更を消すおそれがあるため)。画面は、入れた内容を残したまま、どの設定が書けたかを出す。
- 書く直前に、保存先の条件(`workspace` はフォルダーを開いていて、信頼している)を、拡張機能の側で確かめる(FR-008)。
  条件は、読み込みの時点ではなく、保存の時点で判定する(開いたあとに信頼を取り消された場合)。
- 保存先ごとの初めての保存で、「コメントと順番が失われることがある」と1回だけ通知する(FR-021)。覚えるのは
  `SettingsController` のインスタンスの中の集合で、パネルを閉じて開き直すと忘れる。

## R-10 トークンの割り当ての表の「ある」「ない」の出し方

- Decision: `settings` の `presence` は、名前をキーにした真偽値の対応表。行の「ある」「ない」は、その行の `tokenEnv` が
  `presence` にあるときだけ出す。ないとき(編集中の名前、新しく足した行)は「保存すると分かります」。
  行の下の `_<キー>` 付きは、Webview が、読み込んだ設定にある案件のキーから、`tokenEnvNames` と同じ関数で作り、
  `presence` から引く(キーを足すだけの編集のあとは、保存するまで出ない)。
- Rationale: 名前を作る関数を `core` に1つだけ置き、拡張機能と Webview の両方が使うと、調べる名前と出す名前がずれない。

## R-11 保存先の初期値と切り替え

- Decision: 開くときの保存先は、`workspace` が選べて、そのフォルダーの設定の `projects` に1つ以上あれば `workspace`、
  そうでなければ `global`(FR-007)。選べない理由は `settings` の `workspaceReason`(`no-folder` か `untrusted`)で渡す。
  切り替えは `load` で行い、保存していない変更の確認は Webview の中の確認の帯で行う(Webview では `confirm()` が使えない)。
  確認の「捨てる」を押したときだけ `load` を送る。
- 信頼していないとき: `workspace` の設定は読まない(`inspect()` を呼んでも `workspaceValue` を使わない)。ユーザーの設定を出す(US4-6)。

## R-12 外部への通信がないことの確かめ

- Decision: E2E で、偽の API(127.0.0.1)の受信回数が、画面を開く、切り替える、保存するの前後で0のままであることを確かめる。
  ユニットでは、`SettingsController` が `fetch` を import していないことを、MSW の `onUnhandledRequest: "error"` で確かめる
  (通信すればテストが落ちる)。文書やスクリプトの中身を読むテストは作らない(constitution IV)。

## 質問(推奨で進めたもの)

| 番号 | 質問 | 推奨と採用 |
| --- | --- | --- |
| Q-1 | 画面から受け取る1つのメッセージの大きさの上限を決めてよいか(R-06) | 採用: 各表1,000行、1行の取得元と表記は1,000個、文字列は4,096文字まで |
| Q-2 | 設定の値が配列でなかったとき(例: `projects` が文字列)、画面は空の表を出し、「形が違うため、空として出しています。保存すると置き換わります」と1行出し、保存は断らない形でよいか | 採用: よい。行の形の違い(FR-025)と違い、置き換え先が配列の1つだけで、直す行がないため |
| Q-3 | 画面側の検査を、この機能では作らない(R-03)ことでよいか | 採用: よい。FR-012 は拡張機能の検査だけを必須にしている |
