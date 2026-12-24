/**
 * The one `PrismaClient` server-side code uses, built lazily on first use rather than at module
 * load (`getPrismaClient()`, not a top-level `const`). Importing this module must never throw —
 * `prisma generate` runs during `npm install`'s `postinstall` on hosts (Vercel included) that
 * have no database environment variables configured at all, and any module a route handler
 * imports gets loaded during `next build`'s page-data-collection step even for a route that is
 * never actually called at build time. A throwing top-level client construction broke both.
 *
 * Prisma 7 requires a driver adapter instead of a bare connection URL on the client itself
 * (`prisma.config.ts` holds the separate URL the CLI uses for migrations). Uses `DATABASE_URL`
 * (the pooled connection) — see `.env.example`.
 */
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

declare global {
  var __prisma: PrismaClient | undefined;
}

let productionClient: PrismaClient | undefined;

function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Set it (the pooled runtime connection string) before running " +
        "any database query - see .env.example."
    );
  }
  const adapter = new PrismaPg(connectionString);
  return new PrismaClient({ adapter });
}

/**
 * Returns the shared `PrismaClient`, constructing it on the first call. Cached on `globalThis`
 * outside production so Next.js's dev-mode hot reload doesn't open a fresh connection pool on
 * every edit; cached in a module-scoped variable in production, where each process only ever
 * needs to construct it once anyway.
 */
export function getPrismaClient(): PrismaClient {
  if (process.env.NODE_ENV === "production") {
    if (!productionClient) {
      productionClient = createPrismaClient();
    }
    return productionClient;
  }
  if (!globalThis.__prisma) {
    globalThis.__prisma = createPrismaClient();
  }
  return globalThis.__prisma;
}
