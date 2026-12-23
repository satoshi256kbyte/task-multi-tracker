const js = require("@eslint/js");
const prettier = require("eslint-config-prettier");
const tseslint = require("typescript-eslint");

// 外部サービスには読み取りだけを送る(constitution II)。正規表現のセレクターで、書き込み系の呼び出しを CI で止める。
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
  message: "GET 以外のメソッドは、GraphQL の query を送る github-projects.ts だけで使えます。",
};

module.exports = tseslint.config(
  {
    ignores: [
      "dist/**",
      "out/**",
      "coverage/**",
      "reports/**",
      ".stryker-tmp/**",
      "test-resources/**",
      ".vscode-test/**",
      "node_modules/**",
      ".kiro/**",
      ".agents/**",
      ".specify/**",
    ],
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: __dirname,
      },
    },
  },
  {
    files: ["**/*.js", "**/*.mjs"],
    extends: [tseslint.configs.disableTypeChecked],
  },
  {
    // この設定ファイルだけが CommonJS
    files: ["eslint.config.js"],
    languageOptions: {
      sourceType: "commonjs",
      globals: { require: "readonly", module: "writable", __dirname: "readonly" },
    },
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  {
    files: ["src/**/*.ts"],
    rules: { "no-restricted-syntax": ["error", ...noWrite, noFetch, noPost] },
  },
  {
    files: ["src/adapters/http.ts"],
    rules: { "no-restricted-syntax": ["error", ...noWrite, noPost] },
  },
  {
    files: ["src/adapters/github-projects.ts"],
    rules: { "no-restricted-syntax": ["error", ...noWrite, noFetch] },
  },
  prettier,
);
