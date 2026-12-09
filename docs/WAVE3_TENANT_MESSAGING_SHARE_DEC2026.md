# Wave 3 — Tenant messaging, secure tenant card share, tenant workspace (Draft, local only)

**Status:** developed and tested on Supabase Local only. Nothing applied to production `ynpdtbgmbunntckqmcaf`.
Both features are behind flags that default to off in production builds.

## Scope

| Area | Delivered |
|------|-----------|
| Messaging DB | `tenant_message_batches`, `tenant_message_recipients` (RLS: owner read only; writes only via RPC / service role) |
| Messaging RPC | `create_tenant_message_batch` — owner check per tenant, 1–200 recipients, dedupe of tenant ids, idempotency key per manager, 20 batches/hour, recipients without email → `skipped`, `in_app` recorded as internal note on tenant timeline (no external delivery) |
| Messaging Edge | `send-tenant-messages` — JWT required, atomic claim (`queued → sending`), retries only with `retryFailed: true` and only `failed` recipients (max 3 attempts), partial-failure status. Provider: `TENANT_MESSAGING_PROVIDER=resend|mock`; unset → `mock` on local stack, otherwise **503 `messaging_provider_not_configured`** (production never sends without explicit config) |
| Messaging UI | `TenantMessageModal` (recipient selection / select all, templates, `{{name}}` preview, confirm step, result with sent/failed/skipped, retry failed), bulk entry in tenants list (`הודעה לשוכרים`), single entry in tenant card, history tab `הודעות`. WhatsApp = opens `wa.me` with prepared text, not recorded as sent |
| Share DB | `tenant_card_shares` (SHA-256 token hash only, server-built snapshot from allowlisted sections, expiry 1–30 days, max views 50, revoke), `tenant_card_share_events` (created / viewed / revoked / denied). `token_hash` + `snapshot` are not selectable by clients (column grants) |
| Share RPC | `create_tenant_card_share`, `revoke_tenant_card_share`, `get_shared_tenant_card` (anon allowed; generic `share_unavailable` for unknown/expired/revoked/exhausted; optional restriction to a registered user) |
| Share UI | `TenantShareCardModal` (field selection, live preview, PDF print layout, expiry, optional recipient, one-time URL display, history with views and revoke), public page `/share/tenant/:token` (no-referrer, print) |
| Tenant workspace | Tabs: סקירה, חוזים (units), תשלומים, מסמכים, משימות (open tasks of tenant's properties — read only), הערות, הודעות; quick actions: call, WhatsApp, message, share/PDF, edit |

Never included in a share: ID number, bank details, documents, signatures.
The PDF is a browser print of an internal information sheet — explicitly labelled as not an official, accounting or legal document.

## Files

- `supabase/migrations/DRAFT_20261209180000_tenant_messaging.sql`
- `supabase/migrations/DRAFT_20261209190000_tenant_card_shares.sql`
- `supabase/functions/send-tenant-messages/index.ts`
- `src/lib/services/tenantMessagingService.ts`, `src/lib/services/tenantCardSharesService.ts`, `src/lib/tenantCardSnapshot.ts`
- `src/components/broker/TenantMessageModal.tsx`, `TenantMessageHistory.tsx`, `TenantShareCardModal.tsx`, `TenantTasksPanel.tsx`, `TenantDetailWorkspace.tsx`, `PropertyTenantsSection.tsx`
- `src/components/property/TenantCardSnapshotView.tsx`, `src/pages/share/SharedTenantCardPage.tsx`
- Flags: `VITE_ENABLE_TENANT_MESSAGING`, `VITE_ENABLE_TENANT_CARD_SHARE` (`src/lib/productCapabilities.ts`)

## Tests (Supabase Local `127.0.0.1:54421`)

| Suite | Result |
|-------|--------|
| `node scripts/local-tenant-messaging.mjs` (RPC + Edge, owner / other broker / anon, idempotency, dedupe, parallel claim, partial, retry, in_app) | 20/20 PASS |
| `node scripts/local-tenant-card-shares.mjs` (hash only, no PII leak, wrong token, other broker, invalid section, expiry cap, revoke, restricted recipient, expired, max views, events) | 23/23 PASS |
| `npx playwright test -c playwright.localdb.config.ts tenant-messaging tenant-card-share` (UI→DB) | 6/6 PASS |
| Vitest | 103/103 PASS |
| Build | PASS |
| Demo Playwright (`npx playwright test`) | 217 passed / 7 failed — **identical on clean `main` 1371a2a** (responsive-shell drawer + 2 webkit nav tests under parallel load; pass when run alone) |

Screenshots: `test-results/localdb/wave3-message-result.png`, `wave3-tenant-history.png`, `wave3-share-modal.png`, `wave3-shared-card.png`.

Local run requires `npx supabase functions serve --no-verify-jwt` (the default local edge container only lists functions present at `supabase start`).

## Production rollout (requires separate owner approval — not done)

1. State target: `ynpdtbgmbunntckqmcaf` / `nexestate_v2` / `https://nexestate.co`. Stop on mismatch.
2. Apply `DRAFT_20261209180000` then `DRAFT_20261209190000` (rename without `DRAFT_` prefix) after backup.
3. Deploy Edge `send-tenant-messages`; set `TENANT_MESSAGING_PROVIDER=resend` only after confirming the Resend sender domain. Without it, email sending returns 503 by design.
4. Set `VITE_ENABLE_TENANT_MESSAGING=true`, `VITE_ENABLE_TENANT_CARD_SHARE=true` on Vercel.
5. Smoke test with an internal tenant record only — no messages to real tenants during QA.

## Known limits / follow-ups

- `recipient_not_registered` reveals whether an email belongs to a registered user (to the authenticated broker only). Acceptable for internal sharing; can be made generic if preferred.
- Tasks have no `tenant_id`; the tenant tab shows open tasks of the tenant's properties. A tenant link on tasks would need a schema change.
- Messaging rate limit (20 batches/hour) and share rate limit (30 links/hour) are fixed constants.
- Rollback SQL is at the end of each migration file.
