# Iteration 1B — Demo alignment

Rewires `/demo` to call the Iteration 1 `src/domain` engine for every fee, loyalty, and contract
lifecycle calculation it shows, so the pitch demo displays the real SRS v2.0 Loyalty Fee Plan
instead of the superseded flat 13%/10% model. Only `/demo`'s *inputs* change — its storage model
stays `localStorage` via `store/useAppStore.ts`, and no screen's layout changes. Per
`CLAUDE.md`, this was the one planned exception to the demo-freeze rule.

## Note on this report

This iteration's code shipped in commit `f2f5c6d` ("fix demo"), bundled together with the
original Iteration 1 domain-core work in one commit and one working session. This report was not
written at the time, even though `docs/DEVELOPMENT_PLAN.md` and `docs/ITERATION_0.md` both
referenced it as already existing — a process gap, now closed by backfilling this report and by
the strengthened rule in `CLAUDE.md`'s "Reporting" section (an iteration's report must exist
before anything references it as done, and before the next iteration starts). Everything below
is reconstructed from that commit's diff, not newly written code.

## Summary of changes

- `/demo`'s booking, contract, wallet, provider-dashboard, employer, admin, and login screens now
  call `src/domain` (`offerContract.ts` via the new `lib/booking.ts` adapter, `schedule.ts`,
  `fees.ts`, `loyalty.ts`, `paymentPeriod.ts`) instead of the old flat-rate `lib/fees.ts` and the
  single ad hoc state machine in the old `lib/booking.ts`.
- The superseded 13%/10% flat-fee model is gone: `lib/fees.ts` and `lib/fees.test.ts` are
  deleted. `lib/booking.ts` is now a thin adapter (see its own file header) translating between
  the pure domain shapes and what the demo store/UI consume — it implements no business rule
  itself.
- The prepaid-wallet concept from the original pitch demo is gone, replaced by the real
  escrow-per-payment-period model: the employer funds each period (wage + commission) within its
  funding window, commission is recognised at funding, and the wage releases to the worker on the
  payment date.
- `docs/SRS_v2.0.md`'s BR-LOY-2 prose was corrected to match the owner's OD-01 decision (count
  per contract month, never deduplicated onto one calendar month) — see `docs/ITERATION_0.md`'s
  "OD-01" section and `CLAUDE.md`'s "Open decisions" for the full history of that correction.
- `lib/data/types.ts` now re-exports `PaymentPeriodStatus` from `@/src/domain/paymentPeriod`
  rather than defining its own copy, and widened several demo entity shapes (schedule type,
  commission lines, period status) to match what the domain engine actually produces.

## Files added / changed

**Added**
- `lib/data/clock.ts`, `lib/data/loyalty.ts` — demo-side glue around the domain clock-free design
  and loyalty history, feeding `src/domain/loyalty.ts` from the demo store's data.

**Deleted**
- `lib/fees.ts`, `lib/fees.test.ts` — superseded flat-rate fee model.

**Changed** (demo screens, now reading real fee/loyalty/lifecycle data):
- `app/demo/admin/page.tsx`, `app/demo/book/[id]/page.tsx`,
  `app/demo/booking/[id]/page.tsx`, `app/demo/booking/[id]/contract/page.tsx`,
  `app/demo/employer/page.tsx`, `app/demo/login/page.tsx`,
  `app/demo/provider-dashboard/page.tsx`, `app/demo/provider/[id]/page.tsx`,
  `app/demo/wallet/page.tsx`
- `app/layout.tsx`, `app/page.tsx`, `app/demo/layout.tsx` (banner wording)
- `components/admin/admin-charts.tsx`, `components/booking/fee-breakdown-card.tsx`,
  `components/booking/lifecycle-tracker.tsx`, `components/demo/demo-panel.tsx`,
  `components/payment/momo-modal.tsx`, `components/providers/filters-sidebar.tsx`,
  `components/providers/provider-card.tsx`
- `lib/booking.ts` (rewritten as the thin adapter described above), `lib/data/admin.ts`,
  `lib/data/bookings.ts`, `lib/data/notifications.ts`, `lib/data/options.ts`,
  `lib/data/providers.ts`, `lib/data/seed.ts`, `lib/data/types.ts`, `lib/data/wallet.ts`,
  `lib/format.ts`
- `lib/i18n/dictionary.ts`, `lib/i18n/en.ts`, `lib/i18n/fr.ts` — new/changed strings for the real
  fee plan, escrow flow, and loyalty levels, in both languages from the start per `CLAUDE.md`.
- `docs/DEVELOPMENT_PLAN.md`, `docs/ITERATION_0.md`, `docs/SRS_v2.0.md`, `CLAUDE.md` — see Summary.
- `package.json`, `package-lock.json` — see New dependencies.

## SRS-ID-to-screen mapping

| Screen | Domain modules called | SRS IDs reflected |
|---|---|---|
| `/demo/book/[id]`, `/demo/booking/[id]` | `offerContract.ts`, `schedule.ts`, `fees.ts` | FR-OFF-01..05, FR-CON-01..08, BR-PAY-1..3 |
| `/demo/booking/[id]/contract` | `offerContract.ts` | FR-CON-01..08 (signing step) |
| Fee breakdown card (booking + wallet) | `fees.ts`, `loyalty.ts` | BR-FEE-1..6, BR-LOY-1..7 |
| `/demo/wallet` | `paymentPeriod.ts`, `schedule.ts` | BR-PAY-4..9, FR-PAY-05/07 (display only) |
| `/demo/employer` | `loyalty.ts` | BR-LOY (loyalty summary card) |
| `/demo/provider-dashboard` | `offerContract.ts` | lifecycle tracker for the provider's own bookings |
| `/demo/admin` | `fees.ts`, `paymentPeriod.ts` | analytics totals matching the real fee plan |

## New dependencies

None — this iteration only rewired existing demo code to call `src/domain`; `package-lock.json`
churn in that commit reflects routine lockfile drift, not a new intentional dependency.

## New environment variables

None.

## Database migrations

None — `/demo` remains `localStorage`-backed; no real database exists yet (Iteration 2).

## How to test manually

1. `npm run build && npm run start`, then click through `/demo` end to end per `CLAUDE.md`'s
   standing instruction: login → dashboard → search → provider profile → book → contract →
   wallet; the floating demo panel's role switch, fast-forward, and reset.
2. On the booking/contract screens, confirm the fee breakdown shows a loyalty-tiered rate (12% in
   loyalty months 1-12, 6% in 13-24, 4% from 25, 14% for a short job) rather than the old flat
   13%/10% figures.
3. Use the demo panel's fast-forward to move the simulated clock past loyalty month 12 for a
   repeat employer and confirm the rate drops to 6% automatically.
4. Confirm the wallet screen shows per-period escrow funding/release language, not the old
   prepaid-wallet balance concept.
5. Toggle English/French and confirm the new/changed strings render correctly in both languages.

## Known limitations

- **Dispute resolution in `/demo` is a deliberate simplification**: it goes straight from Open to
  Resolved with one staff decision, not the full Mediation/Appeal sub-state machine that
  `src/domain/dispute.ts` now models (built in the Iteration 1 close-out — see
  `docs/ITERATION_1.md`). This is intentional demo scope, not a bug; wiring the demo to the full
  dispute state machine was never part of this iteration's plan.
- **Termination proration in `/demo` only covers a single-commission-line Monthly period** (calls
  `src/domain/schedule.ts`'s `prorateFinalContractMonth` directly from
  `store/useAppStore.ts`, inline). The Half and Half case, and the now-available generalized
  `src/domain/cancellation.ts` module, are not wired into the demo — see `docs/ITERATION_1.md`'s
  Known limitations for why that rewiring is being treated as a separate, deliberate decision
  rather than done silently here.
- `src/domain/ASSUMPTIONS.md` items 1-5 (made while building the modules this iteration wires in)
  still need founder sign-off.

## Suggested commit message

```
Wire /demo to the real src/domain fee/loyalty/lifecycle engine, retire the flat-rate model
```
