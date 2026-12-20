import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // The admin panel is a Vite app, not Next.js: Next's <Image> rule doesn't apply
  {
    files: ["admin/**/*.{ts,tsx}"],
    rules: { "@next/next/no-img-element": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "admin/dist/**",
    // Wrangler's temporary build files
    "**/.wrangler/**",
  ]),
]);

export default eslintConfig;