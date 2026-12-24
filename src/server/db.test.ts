import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const FAKE_CONNECTION_STRING = "postgresql://user:pass@localhost:5432/db";

describe("getPrismaClient", () => {
  beforeEach(() => {
    vi.resetModules();
    delete globalThis.__prisma;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    delete globalThis.__prisma;
  });

  it("never throws on import, even with no DATABASE_URL set (e.g. a Vercel build's postinstall)", async () => {
    vi.stubEnv("DATABASE_URL", "");
    await expect(import("./db")).resolves.toBeDefined();
  });

  it("throws a clear error naming DATABASE_URL when a query is attempted without it", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const { getPrismaClient } = await import("./db");
    expect(() => getPrismaClient()).toThrow(/DATABASE_URL/);
  });

  it("constructs a client once DATABASE_URL is set", async () => {
    vi.stubEnv("DATABASE_URL", FAKE_CONNECTION_STRING);
    const { getPrismaClient } = await import("./db");
    expect(() => getPrismaClient()).not.toThrow();
  });

  it("caches the client across calls outside production", async () => {
    vi.stubEnv("DATABASE_URL", FAKE_CONNECTION_STRING);
    vi.stubEnv("NODE_ENV", "development");
    const { getPrismaClient } = await import("./db");
    expect(getPrismaClient()).toBe(getPrismaClient());
  });

  it("caches the client across calls in production", async () => {
    vi.stubEnv("DATABASE_URL", FAKE_CONNECTION_STRING);
    vi.stubEnv("NODE_ENV", "production");
    const { getPrismaClient } = await import("./db");
    expect(getPrismaClient()).toBe(getPrismaClient());
  });
});
