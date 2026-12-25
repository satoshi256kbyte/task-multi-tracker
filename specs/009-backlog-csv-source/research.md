# Research: Backlog の CSV の取得元

調べたことと決めたこと。決まりは [docs/外部API.md](../../docs/外部API.md#backlog-の-csv) にあり、ここでは繰り返さない。

## R-01: 文字の形の判定

- Decision: `new TextDecoder("utf-8", { fatal: true, ignoreBOM: false })` で読む。例外になったら `new TextDecoder("shift_jis")` で読む。
  UTF-8 のときは先頭の BOM(U+FEFF)を値に入れない
- Rationale: Node.js 26 の `TextDecoder` は、標準で `shift_jis` を持つ。WHATWG Encoding の `shift_jis` は、Windows-31J(cp932)の
  拡張を含む。追加の依存が要らない
- Alternatives considered: `iconv-lite`(依存が増える)、`chardet` などの推測(誤判定がある。docs は「UTF-8、だめなら Shift_JIS」の2段と決めている)

## R-02: CSV の行の切り分け

- Decision: `csv-parse` の同期版(`csv-parse/sync`)を使う。版は 7.0.3 に固定し(docs/技術スタック.md)、`pnpm-lock.yaml` で OSV-Scanner の対象にする。
  設定は `relax_column_count: true`、`skip_empty_lines: true`、`bom: false`(BOM は R-01 で外す)。行の区切りは自動で LF と CRLF を受ける
- Rationale: 引用符の中の改行と `""` の扱いは、境界の場合が多い。10,000 行の数え方は「引用符の中の改行は1件」(spec の Edge Cases)なので、
  レコード単位で数える必要がある。一般的なライブラリがあるので、自作しない(グローバルの決まり「一般的なツールを優先」)
- Alternatives considered: 自作の状態機械(約40行。引用符の扱いのバグと、変異テストの負担が出る)、`papaparse`(ブラウザ向けの機能が多く、依存が重い)
- 残る点: `csv-parse` は全体を読んでから返す。10 MB で打ち切るので、メモリは 10 MB の数倍で収まる

## R-03: 読み込みの打ち切りと通常のファイルの確認

- Decision: `fs.lstat` で通常のファイル(`isFile()` が真で、シンボリックリンクでない)かを確かめ、`fs.open` で開いて
  10 MB + 1 バイトまで読む。10 MB を超えたら、読み終わる前に打ち切って失敗にする。`lstat` と `open` のあいだに差し替えられる
  場合に備え、開いたあとに `fstat` でも通常のファイルかを確かめる。`fetchedAt` は `fstat` の `mtime`
- Rationale: 名前付きパイプとデバイスを開くと、読み込みが止まるか、終わらない。`lstat` で先に弾く(FR-013)。
  読んでいる間に大きくなるファイルは、サイズを信用せず、読んだバイト数で打ち切る(US3-10)
- Alternatives considered: `stat`(シンボリックリンクをたどってしまう)、サイズだけを見る(読み込み中の増加に弱い)

## R-04: 場所の解決

- Decision: `~/` は `os.homedir()` に直す。絶対パスはそのまま。ワークスペースの設定の相対パスは、設定が書かれたフォルダー
  (ワークスペースのフォルダー)から `path.resolve` し、`path.relative` が `..` で始まる、または絶対パスになるときは形の違いにする。
  ユーザー設定の相対パスは形の違い。末尾は `.toLowerCase().endsWith(".csv")` で見る
- Rationale: FR-013 のとおり。シンボリックリンクは読む直前の `lstat` で拒むので、解決後の実体の確認(`realpath`)は要らない
- Alternatives considered: `realpath` で実体を調べる(シンボリックリンクを許すことになり、FR-013 の「読まない」と食い違う)

## R-05: 同じ `キー` の重複と飛ばす行の数え方

- Decision: 先に、行ごとに FR-010 の検査で「使う、飛ばす」を決める。使う行を `キー` ごとにまとめ、`更新日` が新しい方を残す。
  `更新日` が同じなら、あとの行を使う。飛ばした行の数は、検査で飛ばした行だけ。重複で外れた行は数えない(FR-009)
- Rationale: spec の FR-009、US3-6 のとおり。`更新日` は `YYYY/MM/DD HH:MM` を PC の時差で読み、比べるためだけに使う
- Alternatives considered: 重複の外れも数える(spec の決めと食い違う)

## R-06: 「全行が飛ばす行」と「データ行0件」の区別

- Decision: 1行目の列が足りなければ形の違い(`csvShape`)。データ行が0件なら、空の `tasks` で `complete: true` を返す。
  データ行が1件以上で、使う行が0件なら、`csvShape` を投げて前回のまま残す(FR-011、US3-7、US3-8)
- Rationale: 別のプロジェクトの CSV を置いて、課題が全部消えるのを防ぐ(Q3)

## R-07: トークンの確認を飛ばす位置

- Decision: `refreshSources` と `refetch` の取得元ごとのループで、`source.csv !== undefined` なら、`lookupToken`、`tokenFailure`、
  `confirmBeforeSend`、`gate.get` を通らず、`fetchCsvSource` を呼ぶ。`RateLimitGate` には何も入れない(通信しないので上限の判定がない)
- Rationale: FR-002(環境変数がなくても通知を出さない)。コードの分岐は「取得元の種類」で、テストのための分岐ではない
- Alternatives considered: `lookupToken` が `csv` のとき空のトークンを返す(トークンの層に例外が混ざる)

## R-08: 通知の種類

- Decision: `SourceErrorKind` に `csvUnreadable`(ない、読めない、通常のファイルでない、10 MB 超、行数超)と `csvShape`(列が足りない、
  データ行はあるのに使える行が0件)を足す。飛ばした行があるが読めたときは、形の違いではなく、読めた結果の通知として、課題を置き換えたうえで、「{名前}: CSV の n 行を飛ばしました」と1行で通知する(docs/全体構成.md と同じ文)。
  文には、取得元の名前と数だけを入れる(FR-012)
- Rationale: 既存の `http` などに混ぜると、画面の文が「通信」を指してしまう。種類を分ければ、文を種類から作る既存の決めに合う
- Alternatives considered: 汎用の `invalidResponse` を使い回す(文が合わない)

## R-09: 設定の画面とスキーマ

- Decision: `package.json` の `contributes.configuration` の `projects` の項目の説明に `csv` を足す。画面(008)は変えない。
  `csv` は文字列だけ受け付ける
- Rationale: 008 の範囲に入らないよう、設定の読み書きは settings.ts の検査だけで足りる
