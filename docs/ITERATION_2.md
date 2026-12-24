# Iteration 2 — Database and data layer

Builds `prisma/schema.prisma` (mirroring the SRS §8.1 Release 1 entity list), its first
migration, the server `Clock` service, and the notification outbox — the four things
`docs/DEVELOPMENT_PLAN.md` scopes to this iteration. No API routes, services, or UI yet; those
start in Iteration 3.

## A mid-iteration decision: Prisma 7, not 8

`npm install prisma @prisma/client` installed Prisma 8.0.1 (the current `latest` tag), which
turned out to have replaced the familiar `migrate dev`/`generate`/`validate` local workflow with
a new cloud-platform-first CLI (`prisma contract`/`db`/`migration`, built around signing in to
Prisma's hosted product). That's a bigger shift than a routine version bump and doesn't match
what this document and `CLAUDE.md` already describe ("versioned migrations... never hand-edited
after merge" — the classic Prisma Migrate pattern), so this was raised with the owner rather than
decided silently. **Decision: pinned to Prisma 7** (`prisma@^7.10.1`, `@prisma/client@^7.10.1`),
which keeps the classic workflow this plan was written around. `CLAUDE.md`'s "Carried-over stack
notes" now records the two things that differ from older Prisma habits even at 7: the datasource
`url` moved out of `schema.prisma` into `prisma.config.ts`, and the runtime `PrismaClient` needs
a driver adapter (`@prisma/adapter-pg`) instead of a bare connection string.

## Summary of changes

1. **`prisma/schema.prisma`**: every Release 1 entity from SRS §8.1 — accounts and profiles,
   service categories, vetting, search/shortlists/job-requests, messaging, the Offer/Contract
   lifecycle and its signing trail, payments/escrow/ledger, loyalty, replacements/disputes,
   reviews, notifications, configuration, referrals, and the audit log. Every status enum that
   has a matching `src/domain` state machine (Offer/Contract, Payment Period, Provider
   Verification, Dispute, loyalty month state) is stored as a plain `String` spelled identically
   to that module's status literals, specifically so a row's status can be passed straight into
   the pure domain function with no translation layer. Every money field is `Int` (XAF, BR-FEE-2).
2. **`prisma.config.ts`**: the CLI's schema path and datasource URL (read from `DATABASE_URL` via
   `.env.local`, which the Prisma CLI — unlike `next dev`/`next build` — does not load on its
   own, so this file loads it explicitly).
3. **`src/server/db.ts`**: the one `PrismaClient` instance server code will import, built with the
   `@prisma/adapter-pg` driver adapter (Prisma 7's requirement) and cached on `globalThis` in
   development so Next.js's hot reload doesn't open a new connection pool per edit.
4. **`src/server/clock.ts`**: the `Clock` interface and `systemClock` singleton (Cross-cutting
   decisions: "a single server Clock service is the one place anything server-side reads 'now'
   from"). Also exports `civilDateIn`/`todayIso`, converting an instant to the Africa/Douala
   civil date `src/domain` functions expect as an ISO string parameter (SRS §8.2: stored UTC,
   reasoned about in business-local time). No staging-override implementation yet — that's
   Iteration 10's job; this iteration only adds the one seam it needs.
5. **Notification outbox**: realized as the `Notification`/`NotificationTemplate` models rather
   than a separate outbox table — a `Notification` row's `deliveryStatus` starts `PENDING` and
   *is* the outbox entry; Iteration 10's jobs and Iteration 12's notification feature later flip
   it to `SENT`/`FAILED`. No application code writes to it yet (nothing needs to before
   Iteration 3's auth work).
6. **First migration**: `prisma/migrations/20261224000000_init/migration.sql`, generated with
   `prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script` — a read-only
   diff between an empty schema and this one, computed from the schema file alone with no live
   database connection. Nothing was run against any database this iteration (see Database
   migrations, below).
7. **`.env.example`** created (first variable: `DATABASE_URL`, commented). `.gitignore`'s blanket
   `.env*` rule now excepts `.env.example` so it can actually be committed, per CLAUDE.md's "keep
   `.env.example` current" rule — this exception was missing before and would have silently kept
   it out of every future commit.
8. **`package.json`**: added `@prisma/client`, `prisma`, `@prisma/adapter-pg`, `pg` as
   dependencies; added `postinstall`/`db:generate` (`prisma generate`) and `db:migrate`
   (`prisma migrate dev`) scripts.

## Files added / changed

**Added**
- `prisma/schema.prisma`, `prisma.config.ts`
- `prisma/migrations/20261224000000_init/migration.sql`, `prisma/migrations/migration_lock.toml`
- `src/server/db.ts`, `src/server/clock.ts`, `src/server/clock.test.ts`
- `.env.example`
- `docs/ITERATION_2.md` (this file)

**Changed**
- `.gitignore` — added `!.env.example` exception to the blanket `.env*` ignore rule.
- `package.json`, `package-lock.json` — new dependencies and scripts (see above).
- `docs/DEVELOPMENT_PLAN.md` — Iteration 2's entry marked done, with file references.

## New dependencies

- `prisma` (^7.10.1, dev) / `@prisma/client` (^7.10.1) — the ORM and migration tool named in
  `docs/DEVELOPMENT_PLAN.md`'s tech-stack table. Pinned to 7, not 8 — see above.
- `@prisma/adapter-pg` (7.10.1, matched to the Prisma version) / `pg` (^8.16.3) — Prisma 7's
  required driver-adapter pattern for a Postgres runtime client; `pg` is the underlying driver
  the adapter wraps.

## New environment variables

- `DATABASE_URL` — added to `.env.example` with a one-line comment. Used by `prisma.config.ts`
  (CLI/migrations) and `src/server/db.ts` (runtime client).

## Database migrations

- `20261224000000_init` — the baseline migration, creating every table/enum in
  `prisma/schema.prisma`. **This has not been applied to any database.** There is no reachable
  Postgres instance in this environment (no Docker daemon running, no `psql`), so per
  `CLAUDE.md`'s database rule the migration was generated as a pure schema diff
  (`prisma migrate diff --from-empty`, which touches no datasource) rather than via
  `prisma migrate dev` (which would need to connect to a real database to create its shadow DB).
  `.env.local`'s `DATABASE_URL` is a local placeholder
  (`postgresql://postgres:postgres@localhost:5432/proaid_dev`) — `prisma migrate status` against
  it correctly reports `P1001: Can't reach database server`, confirming nothing was silently
  applied anywhere.

## How to test manually

Since nothing is wired to a live database yet, "testing" this iteration means confirming the
schema and tooling are correct, not clicking through a UI:

1. `npm run typecheck && npm run lint && npm test && npm run build` — all four pass (also
   confirms `prisma generate`'s output typechecks cleanly against `src/server/db.ts`'s usage).
2. `npx prisma validate` — schema is valid.
3. `npx prisma format --check` (or just `prisma format`, which is idempotent) — schema is
   correctly formatted.
4. To actually exercise the migration against a real database: start a local Postgres (for
   example `docker run -p 5432:5432 -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=proaid_dev
   postgres:16`), update `.env.local`'s `DATABASE_URL` if your credentials differ, then run
   `npm run db:migrate` (`prisma migrate dev`) — it should apply `20261224000000_init` cleanly
   with no further changes detected (the schema and the migration were generated together).
5. `npm test` also runs `src/server/clock.test.ts` — confirms `civilDateIn`/`todayIso` convert a
   UTC instant to Africa/Douala's civil date correctly across a midnight boundary.
6. Click through `/demo` end to end per `CLAUDE.md`'s standing instruction — this iteration adds
   no UI and changes nothing `/demo` depends on, so this is a pure regression check.

## Known limitations

- **Never applied to a live database.** The schema and migration are believed correct (they're
  internally consistent and `prisma validate`/`format` pass), but neither `prisma migrate dev`
  nor `prisma db push` has actually been run against a real Postgres instance in this
  environment. The first time this does run against a real dev database is a meaningful
  checkpoint worth the owner doing deliberately, not assuming from this report alone.
- **Release 2-4-only entities are not modeled**: `Course`/`Module`/`Enrolment`/`Certificate` (R3,
  training), `CorporateAccount`/`Subscription` (R4), `AdCampaign`/`AdEvent` (R4). Per
  `docs/DEVELOPMENT_PLAN.md`'s "Out of scope for this iteration list" and `CLAUDE.md`'s
  scope-discipline rule, these aren't forced by any Release 1 requirement, so they're left for
  whichever later iteration actually builds those releases.
- **`StaffRole` is just `User.role`'s enum for now**, not a separate granular-permissions table.
  §8.1 lists `StaffRole, AuditLog | Permissions; immutable log of actions` together; the
  fine-grained permissions half of that is FR-ADM-01, which is Iteration 5's job, not this one's.
  Flagging it here so it's picked up deliberately rather than assumed already done.
- **Offer and Contract are one `Contract` table**, not two separate `Offer`/`Contract` tables as
  §8.1's entity list might suggest at a glance. This matches `src/domain/offerContract.ts`, which
  already models the entire OFFER_SENT→COMPLETED lifecycle as one state machine on one entity —
  splitting the schema into two tables would contradict code that's already built and tested.
  `CounterOffer`/`ContractVersion`/`Amendment`/`Signature` are `Contract`'s child tables, per
  §8.1.
- **A short job's single payment is modeled as a one-row `PaymentPeriod`** (`periodNumber = 1`),
  not a separate code path, so the same `PaymentIntent`/`Payout`/`Refund`/`Dispute`/ledger
  machinery serves both contract lengths uniformly.
- The AuditLog's "never updated or deleted" guarantee (CLAUDE.md) is enforced by the Iteration 3
  audit writer never exposing an update/delete path — not yet by a database-level trigger. Worth
  a note for whoever builds that writer, not a gap in this iteration (the writer doesn't exist
  yet).

## Separately applied, outside this iteration's scope: Next.js security upgrade

Unrelated to the database/data-layer work above, but handled in the same session at the owner's
request: `npm run build` had been stopping once per run with a "known security vulnerability"
advisory for Next.js 16.4.3 before continuing — true since before this iteration, not caused by
it. The owner asked for the suggested upgrade to be run in place on this branch. Next's own
`next upgrade --agent=security` tooling walked through it:

- Checked for duplicate/in-progress upgrade work first (no `gh` CLI available in this
  environment to check the GitHub remote for open PRs — reported as unavailable rather than
  skipped silently; local branches/commits showed nothing in progress).
- Installed the exact target version, Next.js 16.5.3 (confirmed via `next --version`), same
  major as before so no codemod or migration guide applied.
- Set `experimental.agentUpgrade: "security"` in `next.config.ts`, as the upgrade tooling
  requested, opting this app into future security-only upgrade proposals.
- Re-ran all four green-gate commands: `npm run build` now completes in one pass with no
  advisory at all (previously it showed the advisory once, then needed a second run to
  continue past it).

Per `CLAUDE.md`'s git rule, this was **not** committed — the change is left in the working tree
for the owner to review and commit themselves, same as every other change in this session. A
reasonable commit message for just this part, if the owner wants it as its own commit separate
from Iteration 2:

```
Upgrade Next.js 16.4.3 -> 16.5.3 to resolve a known security advisory
```

## Suggested commit message

```
Iteration 2: Prisma schema, first migration, Clock service, notification outbox
```
