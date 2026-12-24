/**
 * The one PrismaClient instance server-side code imports. Prisma 7 requires a driver adapter
 * instead of a bare connection URL on the client itself (`prisma.config.ts` holds the URL the
 * CLI uses for migrations). Cached on `globalThis` in development so Next.js's module hot-reload
 * doesn't open a fresh connection pool on every edit (the standard Next.js/Prisma pattern).
 */
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

declare global {
  var __prisma: PrismaClient | undefined;
}

function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set - see .env.example");
  }
  const adapter = new PrismaPg(connectionString);
  return new PrismaClient({ adapter });
}

export const prisma: PrismaClient = globalThis.__prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalThis.__prisma = prisma;
}
