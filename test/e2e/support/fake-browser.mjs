#!/usr/bin/env node
// E2E 用の偽のブラウザ。VS Code が開こうとした URL を、ファイルに1行ずつ書くだけ。
// VS Code は 127.0.0.1 の URL を確認なしで開くため、開いたことはこのファイルで確かめる。
// run.mjs が環境変数 BROWSER にこのファイルを、TMT_OPENED_URLS に書き先を入れる。
import { appendFileSync } from "node:fs";
import process from "node:process";

const out = process.env["TMT_OPENED_URLS"];
const url = process.argv[2];
if (out !== undefined && url !== undefined) appendFileSync(out, `${url}\n`);
