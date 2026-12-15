# Independent security review — Wave B+ production rollback (local)

**Scope:** `supabase/migrations-held/20261229110000_wave_b_plus_production_rollback.sql`  
**Production execution:** **Not** performed

## Findings

| Area | Assessment |
|------|------------|
| **Privilege** | Restores `SECURITY DEFINER` invite/membership RPCs; `search_path=public, pg_temp` unchanged from authorized baseline. |
| **internal_enqueue drop** | No other references in repo; removing reduces attack surface (no definer insert into `notifications`). |
| **Grants** | Re-applies `REVOKE` from `PUBLIC, anon` + `GRANT EXECUTE TO authenticated` for affected functions — matches `20261224100000` pattern. |
| **Data** | No `DELETE`/`TRUNCATE`; existing `agency_public_broker_members` and `notifications` rows preserved. |
| **RLS** | Unchanged. |
| **Ledger** | New version `20261229110000`; does not delete `20261229100000` history entry. |

## Residual risks after rollback

- Unauthorized migration remains in history (audit trail — correct).
- Future Wave B+ must ship via new forward migration (`20261229120000` local dev) with enum-safe notifications.

**Local functional acceptance (2026-12-14):** `node scripts/local-wave-b-rollback-acceptance.mjs` — enum repro, prod-applied RPC, synthetic invite/accept/isolation, no row deletes, v2 restore for dev.

**Forward note (local only):** `20261229120000` adds `pg_advisory_xact_lock` around daily 25/inviter check for concurrency safety — **not** part of rollback.

**Reviewer conclusion:** Rollback SQL is **appropriate** for restoring authorized behaviour; apply only with owner ack + approval token.