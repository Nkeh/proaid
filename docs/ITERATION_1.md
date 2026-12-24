# Iteration 1 — Domain core

Builds `src/domain`: the fee engine, loyalty-month counting, payment-period scheduling, all four
SRS §7 state machines, and cancellation/termination refund math. Pure, framework-free TypeScript
per `CLAUDE.md` — no Next.js imports, no I/O, no reading the system clock. Makes no changes to
`/demo` (that's Iteration 1B, reported separately in `docs/ITERATION_1B.md`).

This report covers the module in full, including the two state machines and the cancellation
math that were originally left outstanding when most of this iteration first landed, and are now
closed out.

## Note on how this iteration actually shipped

The bulk of `src/domain` (money, fees, loyalty, schedule, the Offer/Contract and Payment Period
state machines) and all of Iteration 1B's demo rewiring were built together in one working
session and one commit (`f2f5c6d`, "fix demo"), without this report having been written at the
time — a process gap `docs/ITERATION_0.md` and `docs/DEVELOPMENT_PLAN.md` both pointed at a
`docs/ITERATION_1B.md` that did not yet exist. The outstanding piece — the Provider Verification
and Dispute state machines, and extracting BR-CAN's refund math into a pure, tested function — was
then finished afterward and is included below. `CLAUDE.md`'s Reporting rule now says explicitly
that an iteration isn't complete, and the next may not start, until its report exists — see that
file's "Reporting" section.

## Summary of changes

1. **Money primitives** (`money.ts`): integer-only XAF arithmetic — round-half-up division, rate
   application, clamped subtraction, and locale-aware formatting (`formatXaf`). BigInt internally;
   never crosses the module boundary (the demo store persists to `localStorage` as JSON, and
   `JSON.stringify` can't serialize BigInt).
2. **Fee engine** (`fees.ts`): BR-FEE-1..6 — the short-job flat rate and the three loyalty-level
   long-contract rates, commission rounding, and commission discounts never going below zero.
   `SRS_V2_FEE_CONFIG` is the one configuration object encoding the current BR-FEE table.
3. **Loyalty counting** (`loyalty.ts`): BR-LOY-1..7, including OD-01 (decided: concurrent long
   contracts each add their own loyalty months, never deduplicated onto one calendar month — see
   `CLAUDE.md`'s "Open decisions"). A `PENDING`/`FUNDED`/`REMOVED` history design reconciles
   BR-FEE-4 (rate frozen at signing) with BR-LOY-2 (only funded months count) — see
   `src/domain/ASSUMPTIONS.md` item 5.
4. **Schedule generation** (`schedule.ts`): civil-calendar-correct date arithmetic (Howard
   Hinnant's algorithm — no `Date` object, no timezone), Monthly (BR-PAY-2) and Half and Half
   (BR-PAY-3) payment-period generation, and `prorateFinalContractMonth` (BR-CAN-2's single-month
   proration primitive, now also reused by `cancellation.ts` below).
5. **Offer/Contract state machine** (`offerContract.ts`): SRS §7.2 in full — offer, counter-offer,
   signing (both parties required), funding (long contracts to Active, short jobs to Funded),
   overdue suspension and resumption, notice and completion, cancellation (pre-Active only — see
   `ASSUMPTIONS.md` item 3), and termination.
6. **Payment Period state machine** (`paymentPeriod.ts`): SRS §7.3 in full — funding window,
   overdue, dispute hold, the three dispute outcomes (full release, partial release with refund,
   full refund), release, payout, and payout failure.
7. **Provider Verification state machine** (new: `providerVerification.ts`): SRS §7.1 in full —
   profile completion, interview booking, review, approval, rejection with a guarded resubmission
   wait (`REJECTION_RESUBMIT_WAIT_DAYS`, §7.1's "(may resubmit after [30] days)" note — see
   `ASSUMPTIONS.md` item 6), document-expiry renewal, suspension, and the staff reinstate-or-ban
   decision. `isSearchableProviderStatus` is the single place that answers whether a profile is
   currently searchable (FR-KYC-05: hidden while Renewal Required).
8. **Dispute state machine** (new: `dispute.ts`): SRS §7.4 in full — acknowledgement, mediation,
   a compound-guarded decision event requiring both a recorded decision and completed money
   actions (`ASSUMPTIONS.md` item 7), appeal, and closure. `isHoldingDisputeStatus` is the single
   place that answers whether a dispute is currently holding its period's release (BR-DIS-3).
9. **Cancellation and termination refund math** (new: `cancellation.ts`): BR-CAN-1..4 as pure,
   tested functions instead of inline store arithmetic —
   - `fullPeriodRefund` (BR-CAN-1): full wage + commission refund for a pre-start cancellation.
   - `proportionalCommissionRefund` (BR-CAN-4): a dispute refund's matching commission share,
     rounded half up like commission itself (`ASSUMPTIONS.md` item 9).
   - `settlePeriodOnTermination` (BR-CAN-2): settles every contract month inside a funded
     payment period on early termination, independently of the others — a month that finished
     before the termination date pays out in full, the month containing it is prorated by days
     worked (via the existing `prorateFinalContractMonth`), and a month that had not started yet
     is fully refunded. This generalizes the proration to any number of commission lines in a
     period, closing the gap where only a single-line Monthly period was covered — a Half and
     Half period's multi-month half now settles correctly too (`ASSUMPTIONS.md` item 8).
   - `DEFAULT_NOTICE_PERIOD_DAYS` (BR-CAN-3): the configurable 14-day default notice constant.

## Files added / changed

**Added** (this pass — closing the outstanding items):
- `src/domain/providerVerification.ts`, `src/domain/providerVerification.test.ts`
- `src/domain/dispute.ts`, `src/domain/dispute.test.ts`
- `src/domain/cancellation.ts`, `src/domain/cancellation.test.ts`
- `docs/ITERATION_1.md` (this file), `docs/ITERATION_1B.md`

**Changed** (this pass):
- `src/domain/ASSUMPTIONS.md` — four new owner-sign-off items (6-9) for the judgment calls made
  while building the three new modules.
- `docs/DEVELOPMENT_PLAN.md` — Iteration 1's entry rewritten from "Done + Outstanding" to "done",
  describing all four state machines and the cancellation module; fixed a cross-reference that
  pointed the branch-coverage known-gap note at `docs/ITERATION_1B.md` (it belongs here, in the
  domain-core report).
- `CLAUDE.md` — the Reporting section now states explicitly that an iteration isn't complete,
  and the next may not start, until its report exists in `docs/`.

**Already in place from the original Iteration 1 pass** (see `docs/ITERATION_1B.md` for the
commit this landed in): `src/domain/money.ts`, `fees.ts`, `loyalty.ts`, `schedule.ts`,
`offerContract.ts`, `paymentPeriod.ts`, and each one's `*.test.ts`.

## New dependencies

None.

## New environment variables

None.

## Database migrations

None — `src/domain` has no I/O.

## How to test manually

`src/domain` is pure logic with no UI, so manual testing is the automated suite plus a read
through the worked examples:

1. `npm run typecheck && npm run lint && npm test && npm run build` — all four pass.
2. `npm run test:coverage` — confirms `src/domain` is at 100% statement/function/line coverage and
   98.71% branch coverage (two lines in `schedule.ts`'s civil-calendar math unreachable in
   practice — see Known limitations).
3. Spot-check a worked example from SRS Appendix B against `fees.test.ts` (already covered by the
   original pass) and a BR-CAN-2 proration against the new `cancellation.test.ts` — e.g. an 80,000
   XAF/month contract terminated 14 days into a 28-day February pays the worker 40,000 and ProAid
   commission 4,800, refunding the other 40,000 wage and 4,800 commission to the employer.
4. Also click through `/demo` end to end per `CLAUDE.md`'s standing instruction — this iteration
   makes no changes to `/demo`, so this is a regression check, not new behavior to verify.

## Known limitations

- `schedule.ts` carries two genuinely unreachable branch lines (negative-era civil-calendar date
  math — dates before 1 BCE on the proleptic Gregorian calendar, which the product will never
  need) — 98.71% branch coverage against NFR 6.6's 100% target, unchanged from before this pass
  and not newly introduced.
- `cancellation.ts`'s `settlePeriodOnTermination` is not yet wired into `/demo`'s
  `store/useAppStore.ts`, which still does its own inline proration (calling
  `prorateFinalContractMonth` directly, Monthly schedules only). Per `CLAUDE.md`'s demo-freeze
  rule, Iteration 1B was the one sanctioned exception for rewiring `/demo`'s inputs to a new
  `src/domain` module; rewiring the termination handler again here would be a second, unplanned
  exception. Left as a deliberate, named follow-up rather than done silently — an owner call on
  whether it's worth touching `/demo` again, or whether this module's first real caller should
  simply be the Iteration 9 payments/escrow work against the real database.
- `src/domain/ASSUMPTIONS.md` items 6-9 (the new modules' judgment calls) still need founder
  sign-off, same as items 1-5 from the original pass.

## Suggested commit message

```
Close out Iteration 1: Provider Verification + Dispute state machines, BR-CAN cancellation math
```
