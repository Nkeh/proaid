import { describe, expect, it } from "vitest";
import {
  canTransition,
  isHoldingDisputeStatus,
  isTerminalDisputeStatus,
  nextStatus,
  type DisputeStatus,
} from "./dispute";

describe("§7.4 Dispute state machine", () => {
  it("walks the happy path from Open to Resolved", () => {
    let status: DisputeStatus = "OPEN";
    status = nextStatus(status, "ACKNOWLEDGE");
    expect(status).toBe("IN_REVIEW");
    status = nextStatus(status, "PROCEED_TO_MEDIATION");
    expect(status).toBe("MEDIATION");
    status = nextStatus(status, "DECIDE", { decisionRecorded: true, moneyActionsDone: true });
    expect(status).toBe("RESOLVED");
  });

  it("requires both the decision and the money actions before resolving", () => {
    expect(canTransition("MEDIATION", "DECIDE")).toBe(false);
    expect(canTransition("MEDIATION", "DECIDE", { decisionRecorded: true })).toBe(false);
    expect(canTransition("MEDIATION", "DECIDE", { moneyActionsDone: true })).toBe(false);
    expect(
      canTransition("MEDIATION", "DECIDE", { decisionRecorded: true, moneyActionsDone: true })
    ).toBe(true);
  });

  it("allows an appeal after resolution, closed by a Super Admin decision", () => {
    let status: DisputeStatus = "RESOLVED";
    status = nextStatus(status, "APPEAL");
    expect(status).toBe("APPEAL");
    status = nextStatus(status, "DECIDE_APPEAL");
    expect(status).toBe("CLOSED");
  });

  it("throws for an invalid transition", () => {
    expect(() => nextStatus("CLOSED", "ACKNOWLEDGE")).toThrow();
  });

  it("reports only Closed as terminal", () => {
    expect(isTerminalDisputeStatus("CLOSED")).toBe(true);
    expect(isTerminalDisputeStatus("RESOLVED")).toBe(false);
  });

  it("holds release only while Open, In Review or Mediation (BR-DIS-3)", () => {
    expect(isHoldingDisputeStatus("OPEN")).toBe(true);
    expect(isHoldingDisputeStatus("IN_REVIEW")).toBe(true);
    expect(isHoldingDisputeStatus("MEDIATION")).toBe(true);
    expect(isHoldingDisputeStatus("RESOLVED")).toBe(false);
    expect(isHoldingDisputeStatus("APPEAL")).toBe(false);
    expect(isHoldingDisputeStatus("CLOSED")).toBe(false);
  });
});
