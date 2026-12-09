# NexEstate — local QA environment state (single stack)

**Stack:** `project_id=nexestate-v2` · API `127.0.0.1:54421` · DB `127.0.0.1:54422` · **one** `functions serve` from `NexEstate-v2` only.

## Bootstrap order (synthetic data only)

1. `node scripts/local-nexestate-db-bootstrap.mjs` — `schema.sql` (×2, `check_function_bodies=off`) + repo migrations
2. Finance #52: `node scripts/local-finance-migrations-verify.mjs` (six drafts `160000`→`33200`)
3. Marketing #28 (from `nx-marketing` paths): `20261207120000_marketing_listings`, `20261208120000_marketing_listings_rls`, `DRAFT_20261209170000_marketing_listings_public_leads`
4. Messaging #50 (from `nx-tenant-messaging`): `DRAFT_20261209180000_tenant_messaging`, `DRAFT_20261209190000_tenant_card_shares`

## Edge functions loaded for QA

| PR | Function(s) | How |
|----|-------------|-----|
| #51 | `complete-signing`, `generate-agreement-pdf`, Hebrew shared | Checkout on `fix/signing-pdf-hebrew-crash` or copy into `NexEstate-v2/supabase/functions` while serve runs |
| #50 | `send-tenant-messages` | Copy from `nx-tenant-messaging` into serve root; **do not commit** on `feat/finance-ledger-local` |

Never run a second `supabase functions serve` from a worktree.

## Last verified (2026-12-09 PM)

| Module | Tests |
|--------|--------|
| Finance `b3f8277`+ | migrations 8/8, ledger 53/53, meter 16/16, Playwright 6/6 |
| Marketing `cef5e9e` | Playwright 6/6 |
| Messaging `f3dd64a` | SQL 20/20 + card 23/23 (with Edge), Playwright 6/6 |