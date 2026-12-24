import { describe, expect, it } from "vitest";
import {
  fullPeriodRefund,
  proportionalCommissionRefund,
  settlePeriodOnTermination,
  type ContractMonthWindow,
} from "./cancellation";
import { SRS_V2_FEE_CONFIG } from "./fees";

describe("fullPeriodRefund (BR-CAN-1)", () => {
  it("refunds the full wage and commission", () => {
    expect(fullPeriodRefund(80_000, 9_600)).toEqual({ refundWage: 80_000, refundCommission: 9_600 });
  });

  it("rejects a negative or non-integer wageTotal", () => {
    expect(() => fullPeriodRefund(-1, 0)).toThrow();
    expect(() => fullPeriodRefund(1.5, 0)).toThrow();
  });

  it("rejects a negative or non-integer commissionTotal", () => {
    expect(() => fullPeriodRefund(80_000, -1)).toThrow();
  });
});

describe("proportionalCommissionRefund (BR-CAN-4)", () => {
  it("refunds the matching share of commission for a partial wage refund", () => {
    // Half the wage refunded -> half the commission refunded.
    expect(proportionalCommissionRefund(80_000, 9_600, 40_000)).toBe(4_800);
  });

  it("refunds the full commission when the full wage is refunded", () => {
    expect(proportionalCommissionRefund(80_000, 9_600, 80_000)).toBe(9_600);
  });

  it("refunds no commission when no wage is refunded", () => {
    expect(proportionalCommissionRefund(80_000, 9_600, 0)).toBe(0);
  });

  it("rounds the proportional share half up", () => {
    // 10,000 * 83,333 / 83,333 isn't a clean test of rounding; use an amount that lands on .5.
    expect(proportionalCommissionRefund(3, 1, 1)).toBe(0); // 1/3 -> 0.33 -> 0
    expect(proportionalCommissionRefund(2, 1, 1)).toBe(1); // 1/2 -> 0.5 -> rounds up to 1
  });

  it("returns zero when the period's wage total is zero", () => {
    expect(proportionalCommissionRefund(0, 0, 0)).toBe(0);
  });

  it("rejects invalid inputs", () => {
    expect(() => proportionalCommissionRefund(-1, 0, 0)).toThrow();
    expect(() => proportionalCommissionRefund(80_000, -1, 0)).toThrow();
    expect(() => proportionalCommissionRefund(80_000, 9_600, -1)).toThrow();
    expect(() => proportionalCommissionRefund(80_000, 9_600, 80_001)).toThrow();
  });
});

describe("settlePeriodOnTermination (BR-CAN-2)", () => {
  it("prorates a single-month Monthly period by days worked, matching prorateFinalContractMonth", () => {
    const month: ContractMonthWindow = {
      contractMonthNumber: 1,
      loyaltyMonthNumber: 1,
      fullWage: 80_000,
      monthStartDate: "2026-02-01",
      monthEndDate: "2026-02-28",
    };
    const result = settlePeriodOnTermination([month], "2026-02-14", SRS_V2_FEE_CONFIG);
    expect(result.months).toHaveLength(1);
    expect(result.months[0].wage).toBe(40_000);
    expect(result.months[0].commission).toBe(4_800);
    expect(result.months[0].refundWage).toBe(40_000);
    expect(result.months[0].refundCommission).toBe(4_800);
    expect(result.payoutWageTotal).toBe(40_000);
    expect(result.payoutCommissionTotal).toBe(4_800);
    expect(result.refundWageTotal).toBe(40_000);
    expect(result.refundCommissionTotal).toBe(4_800);
  });

  it("pays a month in full when termination lands after it already ended", () => {
    const month: ContractMonthWindow = {
      contractMonthNumber: 1,
      loyaltyMonthNumber: 1,
      fullWage: 80_000,
      monthStartDate: "2026-02-01",
      monthEndDate: "2026-02-28",
    };
    const result = settlePeriodOnTermination([month], "2026-03-15", SRS_V2_FEE_CONFIG);
    expect(result.months[0].wage).toBe(80_000);
    expect(result.months[0].commission).toBe(9_600);
    expect(result.refundWageTotal).toBe(0);
    expect(result.refundCommissionTotal).toBe(0);
  });

  it("settles a multi-month Half and Half half: one month worked, the next not yet started", () => {
    const month3: ContractMonthWindow = {
      contractMonthNumber: 3,
      loyaltyMonthNumber: 3,
      fullWage: 80_000,
      monthStartDate: "2026-03-01",
      monthEndDate: "2026-03-31",
    };
    const month4: ContractMonthWindow = {
      contractMonthNumber: 4,
      loyaltyMonthNumber: 4,
      fullWage: 80_000,
      monthStartDate: "2026-04-01",
      monthEndDate: "2026-04-30",
    };
    const result = settlePeriodOnTermination([month3, month4], "2026-03-10", SRS_V2_FEE_CONFIG);

    expect(result.months[0].actualDays).toBe(10);
    expect(result.months[0].totalDaysInMonth).toBe(31);
    expect(result.months[0].wage).toBe(25_806);
    expect(result.months[0].commission).toBe(3_097);

    expect(result.months[1].actualDays).toBe(0);
    expect(result.months[1].wage).toBe(0);
    expect(result.months[1].commission).toBe(0);
    expect(result.months[1].refundWage).toBe(80_000);
    expect(result.months[1].refundCommission).toBe(9_600);

    expect(result.payoutWageTotal).toBe(25_806);
    expect(result.payoutCommissionTotal).toBe(3_097);
    expect(result.refundWageTotal).toBe(134_194);
    expect(result.refundCommissionTotal).toBe(16_103);
  });

  it("rejects an empty months list", () => {
    expect(() => settlePeriodOnTermination([], "2026-02-14", SRS_V2_FEE_CONFIG)).toThrow();
  });
});
