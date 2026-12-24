/**
 * SRS §7.4 Dispute state machine. Pure, framework-free: no I/O, no clock reads — every
 * transition is driven by an explicit event and context the caller supplies. This module only
 * tracks the dispute's own lifecycle; the money consequence of "decision recorded and money
 * actions done" is the already-modeled `DECIDE_DISPUTE` transition on the affected
 * `PaymentPeriod` (see paymentPeriod.ts and, for the proportional commission share, BR-CAN-4 in
 * cancellation.ts) — kept separate so each module stays single-purpose.
 */

export type DisputeStatus = "OPEN" | "IN_REVIEW" | "MEDIATION" | "RESOLVED" | "APPEAL" | "CLOSED";

export type DisputeEvent =
  | "ACKNOWLEDGE"
  | "PROCEED_TO_MEDIATION"
  | "DECIDE"
  | "APPEAL"
  | "DECIDE_APPEAL";

export interface DisputeContext {
  /** Both required for DECIDE: §7.4's "decision recorded and money actions done" is one compound event. */
  decisionRecorded?: boolean;
  moneyActionsDone?: boolean;
}

interface TransitionRule {
  from: DisputeStatus[];
  event: DisputeEvent;
  guard?: (context: DisputeContext) => boolean;
  to: DisputeStatus;
}

const RULES: TransitionRule[] = [
  { from: ["OPEN"], event: "ACKNOWLEDGE", to: "IN_REVIEW" },
  { from: ["IN_REVIEW"], event: "PROCEED_TO_MEDIATION", to: "MEDIATION" },
  {
    from: ["MEDIATION"],
    event: "DECIDE",
    guard: (c) => Boolean(c.decisionRecorded && c.moneyActionsDone),
    to: "RESOLVED",
  },
  { from: ["RESOLVED"], event: "APPEAL", to: "APPEAL" },
  { from: ["APPEAL"], event: "DECIDE_APPEAL", to: "CLOSED" },
];

function matchingRule(
  status: DisputeStatus,
  event: DisputeEvent,
  context: DisputeContext
): TransitionRule | undefined {
  return RULES.find(
    (rule) =>
      rule.from.includes(status) &&
      rule.event === event &&
      (rule.guard === undefined || rule.guard(context))
  );
}

export function canTransition(
  status: DisputeStatus,
  event: DisputeEvent,
  context: DisputeContext = {}
): boolean {
  return matchingRule(status, event, context) !== undefined;
}

export function nextStatus(
  status: DisputeStatus,
  event: DisputeEvent,
  context: DisputeContext = {}
): DisputeStatus {
  const rule = matchingRule(status, event, context);
  if (!rule) {
    throw new Error(`cannot apply event ${event} to dispute status ${status}`);
  }
  return rule.to;
}

export const TERMINAL_DISPUTE_STATUSES: readonly DisputeStatus[] = ["CLOSED"];

export function isTerminalDisputeStatus(status: DisputeStatus): boolean {
  return TERMINAL_DISPUTE_STATUSES.includes(status);
}

/** BR-DIS-3: an open dispute holds release of its affected period only while in these statuses. */
export const HOLDING_DISPUTE_STATUSES: readonly DisputeStatus[] = [
  "OPEN",
  "IN_REVIEW",
  "MEDIATION",
];

export function isHoldingDisputeStatus(status: DisputeStatus): boolean {
  return HOLDING_DISPUTE_STATUSES.includes(status);
}
