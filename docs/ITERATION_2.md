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

## Follow-up fix (same iteration, later pass): Vercel build failure + two skipped deliverables

Vercel's build was failing during `npm install`'s `postinstall` (`prisma generate`) with
`PrismaConfigEnvError: Cannot resolve environment variable: DATABASE_URL`. Root cause:
`prisma.config.ts` used the `env()` helper from `prisma/config`, which throws synchronously the
moment the config file loads — before Prisma even knows the command is `generate`, which needs
no database at all. Vercel's build environment has no `DATABASE_URL`/`DIRECT_URL` set until the
owner adds them (see Vercel environment variables, below), so every build failed at
`postinstall`, before `next build` ever ran.

This pass also added the two Iteration 2 deliverables the original pass's summary above doesn't
mention finishing: the health-check endpoint and the seed script. Both are picked up here rather
than as a new iteration, since they were always this iteration's scope per
`docs/DEVELOPMENT_PLAN.md` — just not finished in the first pass.

1. **`prisma.config.ts`**: reads `process.env.DIRECT_URL ?? process.env.DATABASE_URL` directly
   instead of calling `env()`. Loading the file can no longer throw; only a command that actually
   needs the URL (`migrate dev`, `db push`, ...) fails, with Prisma's own "can't reach database" /
   "no datasource URL" error. `DIRECT_URL` (the non-pooled connection migrations need) is now
   preferred over `DATABASE_URL` for the CLI/migration datasource.
2. **`src/server/db.ts`**: `PrismaClient` construction moved out of module scope into
   `getPrismaClient()`, called lazily on first use (`createPrismaClient()` reads `DATABASE_URL`
   only when invoked). Importing the module can no longer throw — needed because Next's build
   loads every route module during page-data collection even for routes never called at build
   time. Calling `getPrismaClient()` with no `DATABASE_URL` set throws a clear error naming the
   variable. `src/server/db.test.ts` covers both the no-throw-on-import and
   throws-on-first-query-without-the-variable behavior, plus client caching in and out of
   production.
3. **`GET /api/health`** (`app/api/health/route.ts`, NFR 6.7): runs `SELECT 1` through
   `getPrismaClient()`; returns `200 {"status":"ok","database":"up"}` on success, `503
   {"status":"error","database":"down"}` if the query fails or `DATABASE_URL` is missing — never
   the caught error itself, so no connection string or credential can leak into the response.
   Deliberately unversioned (not under `app/api/v1`): infrastructure, not an SRS feature endpoint.
   Exports `export const dynamic = "force-dynamic"` so Next can't treat the GET as static and try
   to execute/cache it once at build time. `route.test.ts` covers the 200, 503-on-query-failure
   (asserting the response body never contains the mocked error's host/credential text), and
   503-on-missing-`DATABASE_URL` cases.
4. **`prisma/seed.ts`** + **`npm run db:seed`**: refuses to run when `NODE_ENV=production`.
   Every write is an upsert or find-or-create, so it's safe to re-run against a database that
   already has this data. Seeds: two offices (Douala, Bamenda — placeholder addresses), the five
   SRS care categories (active), the five Release-4 home-service categories (`isActive: false` —
   not built yet), the default fee config (`SRS_V2_FEE_CONFIG`, mirrored from `src/domain/fees.ts`
   so it can never drift from the domain layer's own default), one staff account per `StaffRole`
   (2FA flagged on, per FR-AUTH-08), 20 fictional providers split across both cities cycling
   through every `ProviderVerificationStatus` (§7.1), and 5 fictional employer households. No real
   people, addresses, or documents anywhere in the fixture data.
5. **`.env.example`**: added `DIRECT_URL`, commented as the direct/non-pooled connection
   migrations need (on Neon, the "unpooled" string), falling back to `DATABASE_URL` if unset.
6. **`package.json`**: added `db:seed` script (`tsx prisma/seed.ts`) and the `tsx` dev dependency
   it needs (`prisma/seed.ts` is plain TypeScript run directly via Node/`tsx`, outside Next's own
   compiler). `vitest.config.ts`'s test `include` glob extended to `app/**/*.test.ts` so
   `route.test.ts` is picked up.

### Files added / changed (this pass)

**Added**
- `app/api/health/route.ts`, `app/api/health/route.test.ts`
- `prisma/seed.ts`
- `src/server/db.test.ts`

**Changed**
- `prisma.config.ts`, `src/server/db.ts` — see above.
- `.env.example` — added `DIRECT_URL`.
- `package.json`, `package-lock.json` — added `db:seed` script and `tsx` dev dependency.
- `vitest.config.ts` — test `include` glob now also matches `app/**/*.test.ts`.

### New dependencies (this pass)

- `tsx` (^4.23.16, dev) — runs `prisma/seed.ts` directly as a script (`npm run db:seed`, and the
  same binary Prisma's `migrations.seed` config entry invokes for `prisma migrate dev`/`db seed`).

### New environment variables (this pass)

- `DIRECT_URL` — added to `.env.example`. Direct/non-pooled Postgres connection, used only by
  `prisma.config.ts` for `migrate`/`db` CLI commands. Falls back to `DATABASE_URL` when unset.

### Reproducing the Vercel failure locally, and confirming the fix

Run with both database variables explicitly unset, matching a fresh Vercel build with no
environment variables configured yet:

```
$ env -u DATABASE_URL -u DIRECT_URL npm ci
...
> proaid@0.1.0 postinstall
> prisma generate
Loaded Prisma config from prisma.config.ts.
Prisma schema loaded from prisma\schema.prisma.
✔ Generated Prisma Client (v7.10.1) to .\node_modules\@prisma\client in 1.55s
added 804 packages, and audited 805 packages in 2m

$ env -u DATABASE_URL -u DIRECT_URL npm run build
> proaid@0.1.0 build
> next build
▲ Next.js 16.5.3 (Turbopack)
✓ Compiled successfully in 6.5s
  Running TypeScript ...
  Finished TypeScript in 22.1s ...
✓ Generating static pages using 3 workers (10/10) in 1073ms
Route (app)
...
├ ƒ /api/health
...
```

Both commands exit 0 with neither variable set — `postinstall`'s `prisma generate` no longer
throws, and `/api/health` builds as a dynamic (`ƒ`) route, confirming it isn't executed or cached
at build time. All four green-gate commands also pass in this state:
`npm run typecheck && npm run lint && npm test && npm run build` (123 tests across 12 files; lint
is clean of errors — two pre-existing warnings come from a stale, gitignored `coverage/` output
directory left over from an earlier `test:coverage` run, unrelated to this change, removed in
this pass).

### Exact Vercel environment variables to set

Set these in the Vercel project's **Settings → Environment Variables**. Point both at a database
provisioned for that environment specifically — never reuse a Production database's URL for
Preview, and never point either at the placeholder in `.env.example`.

| Variable | Environment | Value |
|---|---|---|
| `DATABASE_URL` | Preview | Preview database's **pooled** connection string (Neon: the one whose hostname contains `-pooler`) |
| `DIRECT_URL` | Preview | Preview database's **direct/unpooled** connection string |
| `DATABASE_URL` | Production | Production database's **pooled** connection string |
| `DIRECT_URL` | Production | Production database's **direct/unpooled** connection string |

Development may be left unset in Vercel — local dev reads `.env.local` instead (not read by
Vercel builds at all). With neither variable set in an environment, that environment's build
still succeeds (confirmed above) and `/api/health` serves `503 {"status":"error","database":
"down"}` at request time until the variables are added, rather than failing the build.

### Exact command to apply migrations yourself (not run by this pass — CLAUDE.md's git/database rule)

Against a database you've provisioned for Preview or Production (e.g. a Neon project), with that
database's **direct/unpooled** URL in `DIRECT_URL` (and `DATABASE_URL` set too, since
`prisma.config.ts` falls back to it):

```
DIRECT_URL="<the direct connection string>" npx prisma migrate deploy
```

`migrate deploy` (not `migrate dev`) is the right command here: it applies pending migrations
in order with no prompts and no shadow database, which is what's safe to run against a database
other than your own local one. For your own local development database, `npm run db:migrate`
(`prisma migrate dev`) is still the right command — it also lets Prisma generate a *new*
migration if you've since changed `prisma/schema.prisma`, which `migrate deploy` deliberately will
not do.

After migrating, `npm run db:seed` (refuses on `NODE_ENV=production`) seeds the fixture data
described above — intended for local/Preview databases, not Production.

## Suggested commit message

```
Iteration 2: Prisma schema, first migration, Clock service, notification outbox

Follow-up: fix Vercel postinstall build failure (PrismaConfigEnvError), add
GET /api/health and prisma/seed.ts
```
