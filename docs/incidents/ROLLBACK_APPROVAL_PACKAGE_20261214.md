# Wave B+ production rollback — final approval package (Option B)

**Target:** Supabase `ynpdtbgmbunntckqmcaf` (nexestate.co)  
**Execution:** **Not authorized** until owner signs off on this file’s version + checksum  
**Prod freeze:** remains until rollback applied and verified

## Corrective migration (exact file)

Path: `supabase/migrations-held/20261229110000_wave_b_plus_production_rollback.sql`

**SHA-256 (recomputed 2026-12-14):**  
`2438ad80819ded4237a2cca1b505d0a994044d44279cd47a7814e740195a0638`

**Approval token (when authorized):**  
`ynpdtbgmbunntckqmcaf:20261229110000:2438ad80819ded4237a2cca1b505d0a994044d44279cd47a7814e740195a0638`

The full SQL body is 108 lines — identical to the committed file; do not paste variants from chat. Verify with:

`Get-FileHash -Algorithm SHA256 supabase/migrations-held/20261229110000_wave_b_plus_production_rollback.sql`

## Previous vs restored RPC behaviour

| Function | Unauthorized prod (`20261229100000` as applied) | Restored (`20261229110000` / `20261224100000`) |
|----------|--------------------------------------------------|--------------------------------------------------|
| `invite_agency_member` | Daily 25/inviter (Asia/Jerusalem); inserts member then **`internal_enqueue_user_notification(..., 'agency_invite', ...)`** → **fails** (invalid `notification_type`) | No daily cap; no notification enqueue; **50 pending/agency** cap only |
| `my_agency_memberships` | **10** columns (+ `invited_by_name`, `invited_by_slug`) | **8** columns (baseline) |
| `internal_enqueue_user_notification` | Present (`SECURITY DEFINER` → `notifications`) | **Dropped** |

Production frontend on `main` (`757cb85`) reads **8** membership fields — **compatible** after rollback. Inviter columns ignored if still present; after rollback they are not returned.

## Objects removed or modified

| Object | Action |
|--------|--------|
| `public.internal_enqueue_user_notification(uuid, text, text, text, text)` | **DROP** |
| `public.my_agency_memberships()` | Replace with 8-column definition |
| `public.invite_agency_member(uuid, text, text)` | Replace with baseline body (no notification) |

**Not modified:** tables, RLS policies, `agency_public_broker_members` rows, `notifications` rows, ledger row `20261229100000`.

## Dependency review

- **`internal_enqueue_user_notification`:** only caller in repo is unauthorized/prod-applied `invite_agency_member`. **Safe to drop.**
- **`respond_agency_invite`, `leave_agency`, `remove_agency_member`, …:** unchanged by rollback; no dependency on dropped helper.

## Grants and ownership

End of corrective file re-applies:

- `REVOKE ALL ON FUNCTION … FROM PUBLIC, anon`
- `GRANT EXECUTE ON FUNCTION … TO authenticated`

for `invite_agency_member(uuid, text, text)` and `my_agency_memberships()` — same pattern as `20261224100000_agency_membership_consent.sql`. Owners remain `postgres` / `supabase_admin` as today.

## Independent security review

See `docs/incidents/SECURITY_REVIEW_ROLLBACK_20261214.md` — **conclusion: appropriate** for restoring authorized behaviour; no row deletion; reduced definer surface.

## Expected production effects

1. **Invitations work again** (transaction no longer rolls back on invalid enum).
2. **No in-app invite notifications** until a future approved forward migration (e.g. local `20261229120000` with `type = 'info'`).
3. **`my_agency_memberships`** returns fewer columns — matches deployed UI.
4. **Audit:** ledger keeps `20261229100000`; new entry `20261229110000` when applied.

## Read-only verification (owner-run after apply)

`docs/incidents/ROLLBACK_PRODUCTION_VERIFICATION.md`

## Local acceptance (preserved + functional)

```bash
node scripts/local-wave-b-rollback-acceptance.mjs
```

Includes enum repro, prod-applied RPC load, **synthetic invite fail/succeed**, row preservation, acceptance flow, then forward v2 restore for dev.