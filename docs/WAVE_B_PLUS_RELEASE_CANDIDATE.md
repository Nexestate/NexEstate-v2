# Wave B+ release candidate (post-rollback)

**Forward migration (local / not prod):** `supabase/migrations/20261229120000_wave_b_plus_invite_notify_v2.sql`

## Ordering after corrective rollback

1. Production ledger: `20261229100000` (incident body frozen in docs) — **unchanged**
2. Production apply: `20261229110000` (rollback) — owner-approved only
3. Future: `20261229120000` — **new** approval token; uses `notification type info` + `pg_advisory_xact_lock` for daily 25/inviter

## Acceptance (local)

| Test | Result |
|------|--------|
| `wave-b-plus-agency-membership` (5) | prior pass |
| `wave-b-plus-invite-concurrency` (parallel, daily 25, independent inviters) | pass |
| `local-wave-b-rollback-acceptance.mjs` | pass |

## Advisory lock scope

`pg_advisory_xact_lock(hashtext(v_uid::text), hashtext(v_day_start::text))` — per inviter per Jerusalem calendar day; does not block different inviters.

## Production approval (separate)

Token must name `20261229120000` + SHA of that file when owner approves forward release.