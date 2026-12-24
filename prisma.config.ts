import { defineConfig } from "prisma/config";

/**
 * Prisma 7 CLI configuration (schema location, and the connection URL the CLI uses for
 * `migrate`/`db` commands only — the runtime `PrismaClient` in src/server/db.ts is configured
 * separately, via a driver adapter). Per CLAUDE.md: this must only ever point at the database
 * named by `DATABASE_URL`/`DIRECT_URL` in `.env.local` — never staging or production from this
 * environment.
 *
 * Unlike `next dev`/`next build`, the Prisma CLI is a separate process that does not load
 * `.env.local` on its own, so this file loads it explicitly (optional: CI may set the variables
 * directly instead of providing the file).
 */
try {
  process.loadEnvFile(".env.local");
} catch {
  // .env.local is optional - e.g. CI sets the variables directly without the file.
}

/**
 * Deliberately NOT the `env()` helper from `prisma/config`: that helper throws synchronously
 * while this config file is merely being *loaded*, before any command-specific logic runs — so
 * even `prisma generate` (which needs no database at all) would crash on a host with neither
 * variable set, e.g. a Vercel build. Reading `process.env` directly instead means loading this
 * file never throws; only a command that actually needs the URL (`migrate`, `db push`, ...)
 * fails, with Prisma's own clear "can't reach database" / "no datasource URL" error.
 *
 * `DIRECT_URL` (the direct, non-pooled connection - required by Postgres-over-PgBouncer setups
 * like Neon for anything that holds a long-lived or transactional connection, which migrations
 * do) is preferred for CLI/migration use; `DATABASE_URL` (the pooled connection, used at
 * runtime by src/server/db.ts) is the fallback for a single-connection-string setup that has no
 * separate direct URL.
 */
const migrationDatasourceUrl = process.env.DIRECT_URL ?? process.env.DATABASE_URL;

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: migrationDatasourceUrl,
  },
  migrations: {
    // Lets `prisma migrate dev` / `prisma db seed` run it too; `npm run db:seed` calls the same
    // script directly. prisma/seed.ts refuses to run when NODE_ENV is "production".
    seed: "tsx prisma/seed.ts",
  },
});
