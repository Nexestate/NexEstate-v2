# Production verification after rollback (read-only, owner-run)

**Corrective file:** `supabase/migrations-held/20261229110000_wave_b_plus_production_rollback.sql`  
**SHA-256:** `2438ad80819ded4237a2cca1b505d0a994044d44279cd47a7814e740195a0638`  
**Approval token:** `ynpdtbgmbunntckqmcaf:20261229110000:2438ad80819ded4237a2cca1b505d0a994044d44279cd47a7814e740195a0638`

## After apply (no writes during verify)

1. `invite_agency_member` prosrc **must not** contain `agency_invite`.
2. `internal_enqueue_user_notification` **must not** exist.
3. `my_agency_memberships()` returns **8** columns (no inviter fields).
4. Ledger still contains `20261229100000`; new entry `20261229110000` recorded when applied.
5. Smoke: staging/test invite between two test brokers (not production customers) if available.

## Local acceptance

`node scripts/local-wave-b-rollback-acceptance.mjs` — all steps PASS (2026-12-14).