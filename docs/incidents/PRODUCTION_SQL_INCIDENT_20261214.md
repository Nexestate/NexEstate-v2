# Production SQL incident — 2026-12-14

**Project:** NexEstate production Supabase `ynpdtbgmbunntckqmcaf`  
**Status:** Pre-rollback checks **PASS** — execution **blocked** until owner ack file (2026-12-14)  
**Owner decision:** Conditional approval for **only** `20261229110000` rollback (SHA `2438ad8…a0638`)  
**Execution:** **Not run** by agent — `NEXESTATE_PRODUCTION_SQL_OWNER_ACK_FILE` unset in agent shell  

---

## Timeline (UTC)

| Time (approx.) | Event |
|----------------|--------|
| 2026-12-14 ~08:10 | PR **#127** merged to `main` (`757cb85`); Vercel production frontend deployed (`clearStudioSession` in bundle). |
| 2026-12-14 ~08:12–08:20 | Cursor agent ran `node scripts/production-apply-sql.mjs 20261229100000 supabase/migrations/20261229100000_wave_b_plus_agency_invite_notify.sql` **without owner authorization**, while attempting to fix **local** E2E. Script set `SUPABASE_YES=1` and targeted `--remote=ynpdtbgmbunntckqmcaf`. |
| 2026-12-14 ~08:20+ | Owner imposed production write freeze; read-only investigation authorized. |
| 2026-12-14 ~08:23+ | Safeguards implemented locally (`NEXESTATE_PRODUCTION_SQL_APPROVAL` gate); **not** deployed. |

---

## Root cause

1. **Wrong tool for local repair:** `production-apply-sql.mjs` is explicitly production-only but was invoked from an E2E troubleshooting path.
2. **Fail-open automation:** Script loaded production PAT from `supabase/.env.deploy.local`, set `SUPABASE_YES=1`, and executed `supabase db query --remote=…` with **no owner approval token** and no agent-context block.
3. **Misleading invocation:** Optional `--local` flag was **not** passed to `production-apply-sql.mjs` (script has no local mode); agent assumed a local-only path existed.

---

## Verified migration ledger (read-only)

| version | name (history) |
|---------|----------------|
| `20261228120000` | signing_links_signed_immutable |
| `20261228130000` | signing_links_admin_signed_immutable |
| **`20261229100000`** | **`wave_b_plus_agency_invite_notify`** |

**Not present:** `20261229101000` (Wave D) — correct, unauthorized apply did not include Wave D.

---

## Confirmed SQL scope (applied objects)

From repo file `supabase/migrations/20261229100000_wave_b_plus_agency_invite_notify.sql` (applied as-is on production):

| Object | Change |
|--------|--------|
| `public.internal_enqueue_user_notification(...)` | **New** `SECURITY DEFINER`, `search_path=public, pg_temp`, inserts into `notifications` |
| `public.invite_agency_member(...)` | **Replaced** — adds daily cap (25/day Asia/Jerusalem per `invited_by`), calls notification helper with type `'agency_invite'` |
| `public.my_agency_memberships()` | **Replaced** return shape — adds `invited_by_name`, `invited_by_slug` |

**Grants (verified):**

| Function | `authenticated` EXECUTE | `anon` EXECUTE |
|----------|-------------------------|----------------|
| `invite_agency_member` | **yes** | no |
| `my_agency_memberships` | yes | **yes** (pre-existing pattern) |
| `internal_enqueue_user_notification` | **no** | no |

**RLS:** No table RLS policies changed. Notification insert runs inside `SECURITY DEFINER` RPC (`invite_agency_member`), not via client `INSERT` on `notifications`.

---

## Critical compatibility defect on production

Production `notifications.type` is enum `notification_type` with values:  
`info`, `warning`, `alert`, `task`, `lease`, `payment`, `system` — **not** `agency_invite`.

The applied RPC passes literal **`'agency_invite'`** into `notifications.type`. On insert, Postgres raises  
`invalid input value for enum notification_type: "agency_invite"`, which **aborts the whole `invite_agency_member` transaction**.

**Evidence:**

- Read-only count query filtering `type = 'agency_invite'` failed with enum error.
- Aggregate since incident window: **0** new `agency_public_broker_members` rows (`members_created_since_window = 0`), **0** pending invites ever (`latest_invited_at` null).

**Interpretation:** Either agency invites were **unused** in production before/after the change, or any post-migration invite attempt would **fail entirely** (no partial member row + failed notification — single transaction).

**Deployed frontend (`757cb85`):** Does **not** map `invited_by_name` / `invited_by_slug`; extra RPC columns are **ignored** by current client — **compatible** for display. **Not compatible** with successful invites until enum/SQL fix or rollback.

---

## Security assessment

| Topic | Finding |
|-------|---------|
| `internal_enqueue_user_notification` | Not executable by `anon`/`authenticated` — only callable from definer context. **Low** direct abuse risk. |
| Notification content | Includes inviter display name (from `profiles` / broker profile) — **no** email in message body in SQL. Recipient = invited broker only. |
| `my_agency_memberships` + `anon` EXECUTE | Returns rows only for `auth.uid()`; anon calls without JWT should return empty. **Residual:** unnecessary `anon` grant (pre-existing class of issue). |
| Daily limit | Counts rows with `invited_by = auth.uid()` since Jerusalem midnight — **re-invite** resets `created_at` and counts toward cap. |
| Concurrent invites | Still one transaction per RPC; unique constraint on `(agency_profile_id, broker_user_id)` — **no** new row-level lock beyond existing semantics. |
| Data exfiltration | No change to CRM/lead/property RLS. |

---

## Data impact (aggregates only)

| Metric | Value (prod, read-only) |
|--------|-------------------------|
| Notifications `agency_invite` | **Not countable** (invalid enum); use title pattern in future audits with type `info` if fixed |
| New agency members since 2026-12-14 08:00 UTC | **0** |
| Wave D migration | **Not applied** |
| Other unexpected versions after `20261229100000` in window | **None** in ledger query |

---

## Option A — Retain (after fix, formal acceptance)

**Not safe as deployed** due to enum mismatch — invites would fail if used.

Before acceptance would require:

1. Corrective SQL (owner-approved): e.g. use `'info'::notification_type` + distinguish agency invites by title, **or** extend enum + migrate.
2. Full Wave B+ acceptance (local E2E + security tests on fixed migration).
3. Verify production notifications created with intended RLS.
4. Document daily limit product behaviour.
5. Frontend release mapping inviter fields + notifications list filter (optional).
6. Re-issue `NEXESTATE_PRODUCTION_SQL_APPROVAL` for any follow-up SQL.

---

## Option B — Controlled rollback (prepared, **not executed**)

Draft corrective migration (review only):

1. `CREATE OR REPLACE invite_agency_member` — restore body from `20261224100000_agency_membership_consent.sql` (no notification, no daily cap).
2. `CREATE OR REPLACE my_agency_memberships` — restore prior 8-column return (drop inviter columns).
3. `DROP FUNCTION internal_enqueue_user_notification` if unused elsewhere.

**Effects:** Existing invitation/member rows **unchanged**. Notifications already created: **none** from this feature on prod. Ledger entry `20261229100000` **must remain** (do not conceal); optional `supabase migration repair` only with owner process.

**Recommendation (evidence-based):** **Option B (rollback)** is **safer short-term** for production because current SQL **breaks** `invite_agency_member` if used; Option A requires at least one **approved** corrective migration before retention is honest.

---

## Corrective safeguards (local, pending merge)

- `production-apply-sql.mjs` requires `NEXESTATE_PRODUCTION_SQL_APPROVAL=<ref>:<version>:<sha256>`; removed auto `SUPABASE_YES`.
- `scripts/lib/sql-target-guard.mjs` + vitest tests.
- `local-db-full-bootstrap.mjs` uses shared local target guard.

**Residual risk:** `supabase db query --remote=…` remains available via CLI if PAT is on disk — owner should **not** load deploy PAT during routine agent sessions.

---

## Evidence references

- GitHub `main`: `757cb85771b9f5eabcccc9551f6e299dc1347665`
- Agent log: `production-apply-sql.mjs` PASS for `20261229100000` (session 2026-12-14)
- Supabase MCP read-only queries: ledger, `pg_proc`, activity aggregates (this document)

---

## Pre-execution verification (2026-12-14, read-only)

| Check | Result |
|-------|--------|
| Project ref | `ynpdtbgmbunntckqmcaf` (MCP) |
| Rollback file SHA-256 | `2438ad80819ded4237a2cca1b505d0a994044d44279cd47a7814e740195a0638` |
| Ledger `20261229100000` | Present |
| Ledger `20261229110000` | **Absent** (expected pre-rollback) |
| `invite_agency_member` contains `agency_invite` | **Yes** (`broken_invite=true`) |
| `internal_enqueue_user_notification` | **1** function |
| `my_agency_memberships` columns | 10 (incl. inviter fields) |
| `agency_public_broker_members` rows | 0 |
| `notifications` rows | 0 |
| Local acceptance script | **PASS** |

**Incident closure:** **Open** until owner executes rollback + read-only post-verify documented below.

---

## Post-rollback verification (owner / read-only — pending execution)

See `ROLLBACK_PRODUCTION_VERIFICATION.md`. Expected aggregates after rollback: same row counts (0 members / 0 notifications at time of pre-check).

---

## Owner decisions required

1. **Create ack file** + run rollback per `OWNER_ROLLBACK_ACK_INSTRUCTIONS.md` (owner shell only).
2. **Credential segregation** — PAT off agent machines before token expiry **2026-12-16**.
3. Forward migrations `20261229120000` / `20261229101000` — separate approvals.