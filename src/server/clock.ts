/**
 * The single place server-side code reads "now" from (CLAUDE.md's business-clock rule:
 * `src/domain` never touches `Date.now()`/`new Date()` directly, and nothing server-side should
 * either — every other service reads time through a `Clock`). Swapping `systemClock` for a
 * staging override is how SRS §9.1 acceptance test 6 ("tested with the clock moved forward in
 * staging") and Iteration 10's scheduled-job tests move time forward later without touching any
 * caller — that override does not exist yet; this iteration only adds the one seam it needs.
 */
export interface Clock {
  /** The current instant. */
  now(): Date;
}

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

export const systemClock: Clock = new SystemClock();

/** SRS §8.2: timestamps are stored in UTC and displayed/reasoned about in Africa/Douala time. */
export const BUSINESS_TIME_ZONE = "Africa/Douala";

/**
 * Renders an instant as a timezone-free civil "YYYY-MM-DD" date in `timeZone` — the exact shape
 * every `src/domain` function expects as a date parameter (schedule.ts's ISO date strings).
 */
export function civilDateIn(date: Date, timeZone: string = BUSINESS_TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${lookup.year}-${lookup.month}-${lookup.day}`;
}

/** Today's business-local civil date, read through `clock` — the one call site needs to make. */
export function todayIso(clock: Clock, timeZone: string = BUSINESS_TIME_ZONE): string {
  return civilDateIn(clock.now(), timeZone);
}
