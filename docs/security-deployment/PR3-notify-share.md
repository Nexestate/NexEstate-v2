# Security deployment approval — PR #3 (`notify-share` Edge)

**Status:** Prepared · **NOT deployed to production**

**Migration (manual only):** `supabase/draft/sql/20261205150000_notify_share_delivery_guard.sql`

## Problem

`notify-share` may accept unauthenticated or cross-tenant payloads, enabling email spam or property data leakage.

## Solution

Verify JWT / service role usage, validate `property_id` + sharer identity server-side, rate limits, allow-listed recipients.

## Tests performed (pre-deploy)

- [x] Vitest logic/authorize modules (15 tests) — Dec 2026 on `feat/master-continuation-pr32`
- [ ] Invoke without auth → 401
- [ ] Invoke with user A token for user B property → 403
- [ ] Happy path share email delivered (staging)

## Impact

Existing share flows may fail if clients sent invalid payloads; users retry after fix.

## Deployment order

1. Deploy Edge function to staging
2. Run integration tests
3. Deploy to prod Edge only after approval
4. No DB migration unless PR includes one

## Rollback

Redeploy previous Edge revision in Supabase dashboard.

## Owner actions

- [ ] Approve Edge deploy on `ynpdtbgmbunntckqmcaf`