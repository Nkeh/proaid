import { afterEach, describe, expect, it, vi } from "vitest";

const queryRaw = vi.fn();
vi.mock("@/src/server/db", () => ({
  getPrismaClient: () => ({ $queryRaw: queryRaw }),
}));

describe("GET /api/health", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 with database up when a trivial query succeeds", async () => {
    queryRaw.mockResolvedValueOnce([{ "?column?": 1 }]);
    const { GET } = await import("./route");
    const response = await GET();
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: "ok", database: "up" });
  });

  it("returns 503 with database down when the query fails, without leaking the error", async () => {
    queryRaw.mockRejectedValueOnce(
      new Error("password authentication failed for user \"proaid\" at host secret.internal")
    );
    const { GET } = await import("./route");
    const response = await GET();
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body).toEqual({ status: "error", database: "down" });
    expect(JSON.stringify(body)).not.toMatch(/secret|password|proaid/i);
  });

  it("returns 503 when getPrismaClient itself throws (e.g. DATABASE_URL missing)", async () => {
    vi.doMock("@/src/server/db", () => ({
      getPrismaClient: () => {
        throw new Error("DATABASE_URL is not set.");
      },
    }));
    vi.resetModules();
    const { GET } = await import("./route");
    const response = await GET();
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ status: "error", database: "down" });
  });
});
