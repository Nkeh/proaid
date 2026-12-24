/**
 * SRS §7.1 Provider Verification state machine. Pure, framework-free: no I/O, no clock reads —
 * every transition is driven by an explicit event and context the caller supplies.
 */

export type ProviderVerificationStatus =
  | "PROFILE_INCOMPLETE"
  | "SUBMITTED"
  | "INTERVIEW_SCHEDULED"
  | "UNDER_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "RENEWAL_REQUIRED"
  | "SUSPENDED"
  | "BANNED";

export type SuspensionDecision = "REINSTATE" | "BAN";

export type ProviderVerificationEvent =
  | "SUBMIT"
  | "BOOK_INTERVIEW"
  | "HOLD_INTERVIEW"
  | "APPROVE"
  | "REQUEST_MORE_INFO"
  | "REJECT"
  | "RESUBMIT"
  | "EXPIRE_DOCUMENT"
  | "ACCEPT_RENEWAL"
  | "SUSPEND"
  | "STAFF_DECIDE";

/**
 * §7.1's "Rejected (may resubmit after [30] days)" note names a configurable waiting period but
 * the table gives it no explicit event row — the RESUBMIT transition below and this constant are
 * this module's reading of that note. See src/domain/ASSUMPTIONS.md.
 */
export const REJECTION_RESUBMIT_WAIT_DAYS = 30;

export interface ProviderVerificationContext {
  /** Required for RESUBMIT: days elapsed since the REJECT decision. */
  daysSinceRejection?: number;
  /** Required for STAFF_DECIDE out of Suspended. */
  suspensionDecision?: SuspensionDecision;
}

interface TransitionRule {
  from: ProviderVerificationStatus[];
  event: ProviderVerificationEvent;
  guard?: (context: ProviderVerificationContext) => boolean;
  to: ProviderVerificationStatus | ((context: ProviderVerificationContext) => ProviderVerificationStatus);
}

const RULES: TransitionRule[] = [
  { from: ["PROFILE_INCOMPLETE"], event: "SUBMIT", to: "SUBMITTED" },
  { from: ["SUBMITTED"], event: "BOOK_INTERVIEW", to: "INTERVIEW_SCHEDULED" },
  { from: ["INTERVIEW_SCHEDULED"], event: "HOLD_INTERVIEW", to: "UNDER_REVIEW" },
  { from: ["UNDER_REVIEW"], event: "APPROVE", to: "APPROVED" },
  { from: ["UNDER_REVIEW"], event: "REQUEST_MORE_INFO", to: "SUBMITTED" },
  { from: ["UNDER_REVIEW"], event: "REJECT", to: "REJECTED" },
  {
    from: ["REJECTED"],
    event: "RESUBMIT",
    guard: (c) =>
      c.daysSinceRejection !== undefined && c.daysSinceRejection >= REJECTION_RESUBMIT_WAIT_DAYS,
    to: "SUBMITTED",
  },
  { from: ["APPROVED"], event: "EXPIRE_DOCUMENT", to: "RENEWAL_REQUIRED" },
  { from: ["RENEWAL_REQUIRED"], event: "ACCEPT_RENEWAL", to: "APPROVED" },
  { from: ["APPROVED"], event: "SUSPEND", to: "SUSPENDED" },
  {
    from: ["SUSPENDED"],
    event: "STAFF_DECIDE",
    guard: (c) => c.suspensionDecision !== undefined,
    to: (c) => (c.suspensionDecision === "REINSTATE" ? "APPROVED" : "BANNED"),
  },
];

function matchingRule(
  status: ProviderVerificationStatus,
  event: ProviderVerificationEvent,
  context: ProviderVerificationContext
): TransitionRule | undefined {
  return RULES.find(
    (rule) =>
      rule.from.includes(status) &&
      rule.event === event &&
      (rule.guard === undefined || rule.guard(context))
  );
}

export function canTransition(
  status: ProviderVerificationStatus,
  event: ProviderVerificationEvent,
  context: ProviderVerificationContext = {}
): boolean {
  return matchingRule(status, event, context) !== undefined;
}

export function nextStatus(
  status: ProviderVerificationStatus,
  event: ProviderVerificationEvent,
  context: ProviderVerificationContext = {}
): ProviderVerificationStatus {
  const rule = matchingRule(status, event, context);
  if (!rule) {
    throw new Error(`cannot apply event ${event} to provider verification status ${status}`);
  }
  return typeof rule.to === "function" ? rule.to(context) : rule.to;
}

export const TERMINAL_PROVIDER_VERIFICATION_STATUSES: readonly ProviderVerificationStatus[] = [
  "BANNED",
];

export function isTerminalProviderVerificationStatus(status: ProviderVerificationStatus): boolean {
  return TERMINAL_PROVIDER_VERIFICATION_STATUSES.includes(status);
}

/** Whether a provider's profile is searchable (Approved only — Renewal Required hides it, FR-KYC-05). */
export function isSearchableProviderStatus(status: ProviderVerificationStatus): boolean {
  return status === "APPROVED";
}
