import { describe, expect, it } from "vitest";
import {
  canTransition,
  isSearchableProviderStatus,
  isTerminalProviderVerificationStatus,
  nextStatus,
  REJECTION_RESUBMIT_WAIT_DAYS,
  type ProviderVerificationStatus,
} from "./providerVerification";

describe("§7.1 Provider Verification state machine", () => {
  it("walks the happy path from an incomplete profile to Approved", () => {
    let status: ProviderVerificationStatus = "PROFILE_INCOMPLETE";
    status = nextStatus(status, "SUBMIT");
    expect(status).toBe("SUBMITTED");
    status = nextStatus(status, "BOOK_INTERVIEW");
    expect(status).toBe("INTERVIEW_SCHEDULED");
    status = nextStatus(status, "HOLD_INTERVIEW");
    expect(status).toBe("UNDER_REVIEW");
    status = nextStatus(status, "APPROVE");
    expect(status).toBe("APPROVED");
    expect(isSearchableProviderStatus(status)).toBe(true);
  });

  it("sends an under-review profile back to Submitted when more information is requested", () => {
    expect(nextStatus("UNDER_REVIEW", "REQUEST_MORE_INFO")).toBe("SUBMITTED");
  });

  it("rejects an under-review profile, and refuses an early resubmission", () => {
    const rejected = nextStatus("UNDER_REVIEW", "REJECT");
    expect(rejected).toBe("REJECTED");
    expect(canTransition(rejected, "RESUBMIT")).toBe(false);
    expect(canTransition(rejected, "RESUBMIT", { daysSinceRejection: 1 })).toBe(false);
  });

  it("allows resubmission once the wait period has fully elapsed", () => {
    expect(
      canTransition("REJECTED", "RESUBMIT", {
        daysSinceRejection: REJECTION_RESUBMIT_WAIT_DAYS - 1,
      })
    ).toBe(false);
    expect(
      canTransition("REJECTED", "RESUBMIT", { daysSinceRejection: REJECTION_RESUBMIT_WAIT_DAYS })
    ).toBe(true);
    expect(nextStatus("REJECTED", "RESUBMIT", { daysSinceRejection: REJECTION_RESUBMIT_WAIT_DAYS })).toBe(
      "SUBMITTED"
    );
  });

  it("cycles an approved profile through document expiry and renewal", () => {
    let status: ProviderVerificationStatus = "APPROVED";
    status = nextStatus(status, "EXPIRE_DOCUMENT");
    expect(status).toBe("RENEWAL_REQUIRED");
    expect(isSearchableProviderStatus(status)).toBe(false);
    status = nextStatus(status, "ACCEPT_RENEWAL");
    expect(status).toBe("APPROVED");
  });

  it("suspends an approved profile and requires an explicit staff decision to leave it", () => {
    const suspended = nextStatus("APPROVED", "SUSPEND");
    expect(suspended).toBe("SUSPENDED");
    expect(canTransition(suspended, "STAFF_DECIDE")).toBe(false);
  });

  it("reinstates a suspended provider on staff decision", () => {
    expect(nextStatus("SUSPENDED", "STAFF_DECIDE", { suspensionDecision: "REINSTATE" })).toBe(
      "APPROVED"
    );
  });

  it("bans a suspended provider on staff decision", () => {
    expect(nextStatus("SUSPENDED", "STAFF_DECIDE", { suspensionDecision: "BAN" })).toBe("BANNED");
  });

  it("throws for an invalid transition", () => {
    expect(() => nextStatus("BANNED", "SUBMIT")).toThrow();
  });

  it("reports only Banned as terminal", () => {
    expect(isTerminalProviderVerificationStatus("BANNED")).toBe(true);
    expect(isTerminalProviderVerificationStatus("APPROVED")).toBe(false);
    expect(isTerminalProviderVerificationStatus("REJECTED")).toBe(false);
  });

  it("reports only Approved as searchable", () => {
    expect(isSearchableProviderStatus("APPROVED")).toBe(true);
    expect(isSearchableProviderStatus("PROFILE_INCOMPLETE")).toBe(false);
    expect(isSearchableProviderStatus("SUSPENDED")).toBe(false);
  });
});
