# Security verification results — Dec 2026 (pre-production)

Target project: `ynpdtbgmbunntckqmcaf` · **No production deploy performed in this run.**

---

## Update 8 Dec 2026 — MCP READ-ONLY verification

- **MCP:** `supabase-nexestate` (stdio + scoped PAT) — `execute_sql`, `get_advisors`, `list_edge_functions` OK.
- **PR #32:** merged `6583b65`; Vitest 91; Playwright desktop 24; Vercel success; prod HTTP 200.
- **PR #7 role guard:** Production has RLS on `profiles` but **no** role-escalation trigger from draft migration (not applied).
- **PR #3:** `notify_share_deliveries` table **absent** in prod; Edge `notify-share` v2 ACTIVE (repo hardening not necessarily deployed).
- **PR #6 gap:** `tenants.document_files` and bucket `tenant-documents` from repo migration **not** in prod (`notes` only); `property_favorites` absent.
- **Security advisors:** 18× WARN anon/authenticated callable `SECURITY DEFINER` RPCs; leaked-password protection off.
- **Local isolated stack:** **running** `127.0.0.1:54422` (Insytix untouched on 54321). P0: #7 trigger, #3 idempotency, #21 `renew_lease_atomic`, #28 unique published + RLS sketch — see `scripts/local-p0-integration-tests.sql`.
- **Data integrity (counts only):** 11 active leases past end; 24 rent≠unit on active leases; 1 duplicate-phone tenant group (+5 rows).

## Executed locally (main + cherry-picked test modules from draft PRs)

| Area | What ran | Result |
|------|-----------|--------|
| PR #3 notify-share logic | Vitest: `notifyShareLogic.test.ts` (10), `notifyShareAuthorize.test.ts` (5) | **PASS** |
| PR #7 role guard | `supabase/draft/sql/20261205120000_profiles_role_guard.sql` + `supabase/draft/tests/profile_role_escalation.sql` | **Pending local/staging apply** |
| PR #5 signing RPC | Not merged on main; see branch `phase-0.5b.2/pr-e-rpc-signing` | **Pending isolated DB** |
| PR #6 schema baseline | MCP auth **skipped by owner** — no live schema export | **Blocked** |

**Vitest total after security modules:** 91 tests PASS (`npm run test -- --run`).

## Still required (staging / isolated Supabase)

1. Apply `20261205120000_profiles_role_guard.sql` on **clone** → run `profile_role_escalation.sql` with JWT impersonation.
2. Apply `20261205150000_notify_share_delivery_guard.sql` + deploy hardened `notify-share` Edge → integration tests (no real email; Resend sandbox).
3. PR #5 migration + signing RPC SQL tests on clone.
4. Schema baseline diff: `pg_dump --schema-only` on clone vs `docs/schema` baseline (PR #6).

## Rollback notes

- Profiles: `supabase/rollbacks/profiles_role_guard_rollback.sql` restores prior trigger/policy (verify on clone first).
- Edge: redeploy previous `notify-share` revision from Supabase dashboard.
- Do **not** rollback by re-opening anonymous `notify-share` or permissive profile `UPDATE`.