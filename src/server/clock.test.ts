import { describe, expect, it } from "vitest";
import { civilDateIn, SystemClock, systemClock, todayIso, type Clock } from "./clock";

describe("SystemClock", () => {
  it("reads the real current time", () => {
    const before = Date.now();
    const clock = new SystemClock();
    const now = clock.now().getTime();
    const after = Date.now();
    expect(now).toBeGreaterThanOrEqual(before);
    expect(now).toBeLessThanOrEqual(after);
  });

  it("exports a shared singleton", () => {
    expect(systemClock).toBeInstanceOf(SystemClock);
  });
});

describe("civilDateIn (SRS §8.2: UTC storage, Africa/Douala business time)", () => {
  it("renders Africa/Douala's civil date, one hour ahead of UTC with no DST", () => {
    // 23:30 UTC on Feb 14 is 00:30 on Feb 15 in Africa/Douala (UTC+1, no DST) - crosses midnight.
    const instant = new Date("2026-02-14T23:30:00.000Z");
    expect(civilDateIn(instant)).toBe("2026-02-15");
    expect(civilDateIn(instant, "UTC")).toBe("2026-02-14");
  });

  it("pads single-digit months and days", () => {
    expect(civilDateIn(new Date("2026-01-05T12:00:00.000Z"))).toBe("2026-01-05");
  });
});

describe("todayIso", () => {
  it("reads the civil date through the given clock", () => {
    const fixedClock: Clock = { now: () => new Date("2026-06-01T10:00:00.000Z") };
    expect(todayIso(fixedClock)).toBe("2026-06-01");
  });

  it("accepts a different timezone", () => {
    const fixedClock: Clock = { now: () => new Date("2026-06-01T23:30:00.000Z") };
    expect(todayIso(fixedClock, "UTC")).toBe("2026-06-01");
  });
});
