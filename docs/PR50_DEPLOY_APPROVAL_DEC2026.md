# PR #50 — Tenant messaging & tenant card share deploy approval

**Branch:** `feat/tenant-messaging-local` @ **`f3dd64a`**  
**Target:** `ynpdtbgmbunntckqmcaf` only · **not applied**

## Migrations (order)

1. `DRAFT_20261209180000_tenant_messaging.sql`
2. `DRAFT_20261209190000_tenant_card_shares.sql`

## Local QA (2026-12-09)

| Suite | Result |
|-------|--------|
| `node scripts/local-tenant-messaging.mjs` (Edge + mock provider) | **20/20** |
| `node scripts/local-tenant-card-shares.mjs` | **23/23** |
| Playwright `tenant-messaging` + `tenant-card-share` | **6/6** |

Requires **one** `functions serve` from `NexEstate-v2` with `send-tenant-messages` present (see `docs/LOCAL_QA_ENV_STATE_DEC2026.md` on finance branch).

## Prod flags

- `VITE_ENABLE_TENANT_MESSAGING=false` until DB + Edge approved
- `VITE_ENABLE_TENANT_CARD_SHARE=false`
- `TENANT_MESSAGING_PROVIDER` unset → **503** (no accidental email)

מדריך בעלים: `OWNER_RELEASE_RUNBOOK_DEC2026.md` (ענף finance). תלות: **#35** לא חובה; **#49** לפני שיווק ציבורי במקביל.

## Owner GO

- [ ] Apply migrations on staging → re-run suites
- [ ] Deploy `send-tenant-messages`
- [ ] Set Resend only after domain approval