import { defineConfig } from "vitest/config";

// カバレッジのしきい値は docs/品質.md の表のとおり。下回ると終了コード1で終わる。
export default defineConfig({
  test: {
    include: ["test/unit/**/*.test.ts", "test/property/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/core/**", "src/adapters/**", "src/config/**", "src/storage/**"],
      reporter: ["text", "json-summary"],
      thresholds: {
        "src/core/**": { lines: 95, branches: 90 },
        "src/adapters/**": { lines: 85, branches: 80 },
        "src/config/**": { lines: 85, branches: 80 },
        "src/storage/**": { lines: 85, branches: 80 },
      },
    },
  },
});
