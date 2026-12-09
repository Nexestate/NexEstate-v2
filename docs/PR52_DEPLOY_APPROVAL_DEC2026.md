# PR #52 — Finance manual ledger deploy approval (draft SQL + app flag)

**Target:** Supabase `ynpdtbgmbunntckqmcaf` only · **NOT applied** · `VITE_ENABLE_FINANCE_LEDGER` remains **off** in prod until approved.

**Branch / HEAD:** `feat/finance-ledger-local` — update SHA at merge time (last QA: `0d2e155`+).

## Draft migration order (valid timestamps)

| Order | File | Notes |
|------:|------|--------|
| 1 | `20261209160000_finance_phase_b_core.sql` | Core tables |
| 2 | `20261209210000_finance_phase_b_services.sql` | RPCs + views |
| 3 | `20261209220000_finance_phase_b_extended.sql` | Rent basis, catalog prefs |
| 4 | `20261209230000_finance_meters_phase_d.sql` | Meters |
| 5 | `20261209233100_finance_phase_cd.sql` | Charge RPC, ancillary (renamed from ~~240000~~) |
| 6 | `20261209233200_finance_renewal_and_meter_alloc.sql` | Renewal RPC, view refresh (renamed from ~~241000~~) |

Invalid hour `24:xx` ids must **not** be used in prod migrations.

## Pre-deploy

- [ ] Owner approval on this doc + PR #52 merge SHA
- [ ] Staging/local: full script suite PASS on target DB snapshot
- [ ] `VITE_ENABLE_FINANCE_LEDGER=true` only on approved env after DB apply
- [ ] No change to `lease_payments` legacy rows / no backfill without separate approval

## Local QA gates (required)

- `node scripts/local-finance-ledger.mjs` — 53/53
- `node scripts/local-finance-meter-qa.mjs` — shared 2/5/10
- Playwright `finance-ledger`, `finance-phase-cd`, `finance-shared-meter` — UI→DB
- Vitest `meterAllocation` — rounding / 100%

## Rollback

- Disable flag in Vercel env → redeploy frontend
- DB: no destructive rollback script bundled; new tables are additive — rollback = flag off + optional manual void of test charges only if ever applied to prod by mistake

## Lease renewal + finance copy (honest semantics)

- **Not one end-to-end DB transaction:** `createRenewalLease` inserts the new lease, may close the previous lease, then calls RPC `finance_copy_renewal_terms`. Only the RPC runs inside Postgres.
- **If finance copy fails:** new lease is set `is_active: false`; previous lease is re-opened (`is_active: true`) when it had been closed — avoids a live lease without copied instruments/charges setup.
- **RPC copies:** payment instruments + ancillary charge templates only — **not** receipts, historical checks, or posted invoices.
- **Meter duplicate charges:** unique index on `(metadata->>'meter_reading_id', tenant_id)` so shared readings can allocate per tenant without false duplicate errors.

## Out of scope

Payment providers, prod clearing, accounting documents.