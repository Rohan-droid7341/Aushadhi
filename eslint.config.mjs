// Owner: Shared — Anjali (P1 / tooling)
import js from "@eslint/js";
import ts from "typescript-eslint";
export default ts.config(
  { ignores: ["**/.next/**", "**/next-env.d.ts", "**/api.generated.ts"] },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    files: ["**/*.{ts,tsx,js,mjs}"],
    languageOptions: {
      globals: { process: "readonly", console: "readonly" },
    },
    rules: { "@typescript-eslint/no-explicit-any": "error" },
  },
);
