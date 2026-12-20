/* Drizzle Kit config: turns db/schema.ts into SQL migration files in /migrations.
 * Wrangler applies those files to D1 (see "migrations_dir" in wrangler.jsonc). */
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./db/schema.ts",
  out: "./migrations",
});