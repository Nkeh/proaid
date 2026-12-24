import { defineConfig, env } from "prisma/config";

/**
 * Prisma 7 CLI configuration (schema location, and the connection URL the CLI uses for
 * `migrate`/`db` commands only — the runtime `PrismaClient` in src/server/db.ts is configured
 * separately, via a driver adapter). Per CLAUDE.md: this must only ever point at the database
 * named by `DATABASE_URL` in `.env.local` — never staging or production from this environment.
 *
 * Unlike `next dev`/`next build`, the Prisma CLI is a separate process that does not load
 * `.env.local` on its own, so this file loads it explicitly (optional: CI may set
 * `DATABASE_URL` directly instead of providing the file).
 */
try {
  process.loadEnvFile(".env.local");
} catch {
  // .env.local is optional - e.g. CI sets DATABASE_URL directly without the file.
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: env("DATABASE_URL"),
  },
});
