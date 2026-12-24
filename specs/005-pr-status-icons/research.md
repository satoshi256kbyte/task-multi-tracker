# Research: サービス・種類のアイコンと PR/MR の状態の札

NEEDS CLARIFICATION はなし。docs/ がすでに決めていない隙間だけを書く。

## R-01 状態の読み取りの切り分け

- Decision: 課題の取得とは別の関数(`review-github.ts`、`review-gitlab.ts`)にし、課題を取り終えてから呼ぶ。失敗は握りつぶさず
  「状態の失敗」として返し、課題の取得の結果は変えない。
- Rationale: 状態だけの失敗で課題を失わず、最終更新も進められる(FR-012)。GitHub の Projects だけは `items` の取得に含める(FR-009)。
- Alternatives: 課題の取得と1つの関数にする案は、状態の失敗で課題まで失敗に見えるので採らない。

## R-02 GraphQL の失敗の見分け

- Decision: HTTP 200 でも、本文に `errors` があれば失敗にする。エラーの文は `errors` の文面を使わず、サービス名、取得元、
  「状態」の種別だけで作る。
- Rationale: GitHub と GitLab の GraphQL は、一部の項目の失敗を 200 で返す。文面にはトークンや内部の情報が入りうる(constitution I)。
- Alternatives: `data` が取れていれば使う案は、部分的な成功を「状態が分かる」と見せるので採らない。

## R-03 札の決め方を1か所にする

- Decision: `deriveTags(task)` が札の配列(並びは下書き、承認、CI、競合)を返し、`tagRank` が順位を返す。表示、絞り込み、数え、
  並びは、すべてこの関数を使う。
- Rationale: 4か所で別々に判定すると、札と絞り込みの結果がずれる(SC-007)。プロパティで1か所を確かめれば足りる。
- Alternatives: 描画のときだけ判定する案は、絞り込みと数えが別の判定になるので採らない。

## R-04 アイコン

- Decision: GitHub と GitLab は Simple Icons の SVG、種類は codicon の SVG(`issues`、`git-pull-request`)を、`media/icons/` に
  ファイルとして置く(済み)。Backlog はロゴを使わず、文字の「Backlog」を小さく出す(設計 PR #38、docs/画面構成.md)。
  画像は CSS の `background-image` と `mask-image` で、`{{media}}` から読む(`webview/index.html`)。種類は、テーマの文字の色にする。
  GitHub のロゴだけ、明るい版と暗い版を CSS で切り替える。
- Rationale: docs/画面構成.md の決め。外部読み込みなしで CSP に合う(FR-003)。
- Alternatives: codicon のフォントを同梱する案は、フォントの読み込みを CSP に足すので採らない。ロゴの色を変える案は、ガイドラインに反する。
  Backlog の PNG のロゴは、ヌーラボの使用条件のため使わない。
- 実装のときの確認: 各ロゴ、アイコンのライセンス表記を `media/icons/NOTICE.md` に書く(個人用で公開しないが、出どころを残す)。

## R-05 コントラスト比

- Decision: 札の塗りの色と文字の色は、`src/core/contrast.ts` の WCAG の式(相対輝度)で計算し、テストで 4.5:1 以上を確かめる。
  色の組は、明るいテーマと暗いテーマのそれぞれを定数で持つ。アイコンは 3:1 以上を、テーマの文字の色の代表値で確かめる。
- Rationale: SC-008 は「比の計算」を自動で確かめる。実際の見え方は手動で確かめる。
- Alternatives: 目視だけの案は、色を直したときに戻りを見つけられないので採らない。

## R-06 GitHub のトークンの権限

- Decision: 実装のとき、本物の fine-grained token(Pull requests と Commit statuses の Read-only)で `statusCheckRollup` が
  読めるか確かめる。足りなければ README の権限の表に足す。コードの分岐は作らない。
- Rationale: docs/外部API.md の決め。確かめられるのは本物のサービスだけで、この計画では決められない。
- Alternatives: 権限を広く案内する案は、読み取り専用の決まり(constitution II)に反するので採らない。

## R-07 控えの版

- Decision: 版は 4(済み)。版 3 以前は使わず、空から始め、「保存した内容の形が変わりました。全部取り直してください」と通知する(FR-015)。
  `review` が決まった値以外のときは、そのタスクだけ `null` にし、控え全体は捨てない。
- Rationale: docs/データ構造.md の決め。移行は、取り直せば済むので作らない。
- 前提: 版 3 は 004-pr-branches で、main に入り取り込み済み。この機能は版を上げない(`cache.ts` は版 4 と `review` の検査を持つ)。

## R-08 テストの割り当て

- Decision: シナリオ3つに E2E を1本ずつ足す。札の決め方、順位、絞り込み、数え、状態の写し、控えの検査、コントラスト比は
  ユニットとプロパティで確かめる。
- Rationale: constitution IV。ビジネスロジック以外は E2E だけ。
