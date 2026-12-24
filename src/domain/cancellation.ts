/**
 * BR-CAN: cancellation, termination and refund math. Pure, framework-free; delegates every
 * money computation to the already-tested primitives in fees.ts/schedule.ts/money.ts rather
 * than recomputing anything, per CLAUDE.md.
 *
 * This closes the Iteration 1 gap noted in docs/DEVELOPMENT_PLAN.md: the proration used on
 * termination was previously inlined in store/useAppStore.ts and only handled a Monthly
 * period's single commission line. `settlePeriodOnTermination` below generalizes to any number
 * of contract-month lines in a period, so a Half and Half period (two months per half) settles
 * correctly too.
 */

import { calculateContractMonthFee, type FeeConfig } from "./fees";
import { divideRoundHalfUp } from "./money";
import { daysBetween, prorateFinalContractMonth, type ProratedMonth } from "./schedule";

/**
 * BR-CAN-3 default notice period for either party to end a long contract, unless the contract
 * states otherwise. Configurable by a Super Admin (OD-11).
 */
export const DEFAULT_NOTICE_PERIOD_DAYS = 14;

/** BR-CAN-1: cancelled before the contract's start date — nothing has been delivered yet. */
export interface FullRefund {
  refundWage: number;
  refundCommission: number;
}

/**
 * BR-CAN-1: a full refund of a period's wage and commission, for cancellation before the
 * contract (or payment period) ever started. No proration applies because no days were worked.
 */
export function fullPeriodRefund(wageTotal: number, commissionTotal: number): FullRefund {
  if (!Number.isInteger(wageTotal) || wageTotal < 0) {
    throw new Error("wageTotal must be a non-negative integer");
  }
  if (!Number.isInteger(commissionTotal) || commissionTotal < 0) {
    throw new Error("commissionTotal must be a non-negative integer");
  }
  return { refundWage: wageTotal, refundCommission: commissionTotal };
}

/**
 * BR-CAN-4: when a dispute decision refunds part of a period's wage, it must also refund the
 * matching share of commission, rounded half up (BR-FEE-2's rounding rule applied here too).
 * `refundedWage` is the wage amount Operations decided to refund; `wageTotal`/`commissionTotal`
 * are the period's full frozen figures.
 */
export function proportionalCommissionRefund(
  wageTotal: number,
  commissionTotal: number,
  refundedWage: number
): number {
  if (!Number.isInteger(wageTotal) || wageTotal < 0) {
    throw new Error("wageTotal must be a non-negative integer");
  }
  if (!Number.isInteger(commissionTotal) || commissionTotal < 0) {
    throw new Error("commissionTotal must be a non-negative integer");
  }
  if (!Number.isInteger(refundedWage) || refundedWage < 0 || refundedWage > wageTotal) {
    throw new Error("refundedWage must be an integer between 0 and wageTotal");
  }
  if (wageTotal === 0) {
    return 0;
  }
  return divideRoundHalfUp(commissionTotal * refundedWage, wageTotal);
}

/** One contract month inside the payment period being settled on termination. */
export interface ContractMonthWindow {
  contractMonthNumber: number;
  /** Frozen at signing (BR-FEE-4); untouched by proration here. */
  loyaltyMonthNumber: number;
  /** This month's full, unprorated wage as originally scheduled. */
  fullWage: number;
  monthStartDate: string;
  /** Inclusive. */
  monthEndDate: string;
}

export interface SettledContractMonth extends ProratedMonth {
  contractMonthNumber: number;
  fullWage: number;
  refundWage: number;
  refundCommission: number;
}

export interface PeriodTerminationSettlement {
  months: SettledContractMonth[];
  payoutWageTotal: number;
  payoutCommissionTotal: number;
  refundWageTotal: number;
  refundCommissionTotal: number;
}

/**
 * Days of `window` actually worked by `terminationDate`, clamped to [0, totalDaysInMonth]: a
 * month that ended before termination is fully worked, one that had not started yet is zero.
 */
function daysWorkedInMonth(window: ContractMonthWindow, terminationDate: string): number {
  const totalDaysInMonth = daysBetween(window.monthStartDate, window.monthEndDate) + 1;
  const daysElapsed = daysBetween(window.monthStartDate, terminationDate) + 1;
  return Math.max(0, Math.min(daysElapsed, totalDaysInMonth));
}

/**
 * BR-CAN-2: settles a funded-but-not-yet-released payment period when a long contract ends
 * (with notice, or terminated) partway through it. Each contract month inside the period
 * resolves independently of the others by days actually worked: a month that finished before
 * `terminationDate` pays out in full, the month containing `terminationDate` is prorated by
 * days worked, and a month that had not started yet is fully refunded. Works for a Monthly
 * period (one month) and a Half and Half period (several months per half) alike.
 */
export function settlePeriodOnTermination(
  months: ContractMonthWindow[],
  terminationDate: string,
  feeConfig: FeeConfig
): PeriodTerminationSettlement {
  if (months.length === 0) {
    throw new Error("months must not be empty");
  }

  const settled: SettledContractMonth[] = months.map((window) => {
    const totalDaysInMonth = daysBetween(window.monthStartDate, window.monthEndDate) + 1;
    const actualDays = daysWorkedInMonth(window, terminationDate);
    const prorated = prorateFinalContractMonth(
      window.fullWage,
      actualDays,
      totalDaysInMonth,
      window.loyaltyMonthNumber,
      feeConfig
    );
    const fullFee = calculateContractMonthFee(window.fullWage, window.loyaltyMonthNumber, feeConfig);
    return {
      ...prorated,
      contractMonthNumber: window.contractMonthNumber,
      fullWage: window.fullWage,
      refundWage: window.fullWage - prorated.wage,
      refundCommission: fullFee.commission - prorated.commission,
    };
  });

  return {
    months: settled,
    payoutWageTotal: settled.reduce((sum, m) => sum + m.wage, 0),
    payoutCommissionTotal: settled.reduce((sum, m) => sum + m.commission, 0),
    refundWageTotal: settled.reduce((sum, m) => sum + m.refundWage, 0),
    refundCommissionTotal: settled.reduce((sum, m) => sum + m.refundCommission, 0),
  };
}
