import { NextResponse } from "next/server";
import { getPrismaClient } from "@/src/server/db";

/**
 * NFR 6.7 (Observability): "Health check endpoint and external uptime monitoring." Deliberately
 * unversioned (not under `app/api/v1`) - this is infrastructure, not an SRS feature endpoint.
 *
 * `force-dynamic` is required, not optional: without it, Next.js may treat this GET handler as
 * static and try to execute (and cache) it once at build time - which would fail the build on a
 * host with no database configured yet, the exact problem this route exists to report cleanly
 * at request time instead.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const prisma = getPrismaClient();
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", database: "up" }, { status: 200 });
  } catch {
    // Never include the caught error: it can carry connection details (host, credentials).
    return NextResponse.json({ status: "error", database: "down" }, { status: 503 });
  }
}
