// 「読み取り専用の検査」。外部サービスには読み取りだけを送る(constitution II)。
// 書き込み系の呼び出しを、正規表現のセレクターで CI の専用の手順で止める。書き方の検査(eslint.config.js)とは分けている。
const tseslint = require("typescript-eslint");

const noWrite = [
  {
    selector: "Literal[value=/^(PUT|PATCH|DELETE)$/i]",
    message: "書き込み系の HTTP メソッドは使えません(constitution II)。",
  },
  {
    selector: "Literal[value=/\\bmutation\\b/i], TemplateElement[value.raw=/\\bmutation\\b/i]",
    message: "GraphQL の mutation は使えません(constitution II)。",
  },
  {
    selector: "ImportDeclaration[source.value=/^(node:)?https?$/]",
    message: "通信は src/adapters/http.ts の requestJson だけを使います。",
  },
  {
    selector: "NewExpression[callee.name=/^(XMLHttpRequest|WebSocket)$/]",
    message: "通信は src/adapters/http.ts の requestJson だけを使います。",
  },
];
const noFetch = {
  selector: "CallExpression[callee.name='fetch']",
  message: "fetch は src/adapters/http.ts だけで使います。",
};
const noPost = {
  selector: "Property[key.name='method'][value.value=/^(?!GET$)/]",
  message:
    "GET 以外のメソッドは、GraphQL の query を送る github-projects.ts、gitlab.ts、review-github.ts、review-gitlab.ts だけで使えます。",
};

module.exports = tseslint.config(
  { files: ["src/**/*.ts"], languageOptions: { parser: tseslint.parser } },
  {
    files: ["src/**/*.ts"],
    rules: { "no-restricted-syntax": ["error", ...noWrite, noFetch, noPost] },
  },
  {
    files: ["src/adapters/http.ts"],
    rules: { "no-restricted-syntax": ["error", ...noWrite, noPost] },
  },
  {
    // GraphQL の query だけを送る。mutation は noWrite が止める
    files: [
      "src/adapters/github-projects.ts",
      "src/adapters/gitlab.ts",
      "src/adapters/review-github.ts",
      "src/adapters/review-gitlab.ts",
    ],
    rules: { "no-restricted-syntax": ["error", ...noWrite, noFetch] },
  },
);
