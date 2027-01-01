import next from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  { ignores: [".next/**", "node_modules/**", "next-env.d.ts", "data/**", ".e2e-data/**", "playwright-report/**", "test-results/**"] },
  ...next,
  ...nextTs,
  {
    files: ["src/lib/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: ["@/server/*", "@/app/*", "next/*", "better-sqlite3", "drizzle-orm*"] }],
    },
  },
];
export default config;
