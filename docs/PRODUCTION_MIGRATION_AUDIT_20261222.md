# Production migration audit — 2026-12-22 (ynpdtbgmbunntckqmcaf)

## Context

During Owner UAT hotfix work, `supabase db push` was used once. The approved long-term mechanism is **`node scripts/production-apply-sql.mjs <version> <file>`** (single-file SQL + `migration repair`).

## Read-only ledger verification

| Check | Result |
|-------|--------|
| Last migration before hotfix (expected) | `20261221120000` (PR #86 revoke videos RPC) |
| Newest remote migration | `20261222103000` (`marketing_listings_authenticated_grants`) |
| Migrations between `20261221120000` and `20261222103000` | **None** — only `20261222103000` added |
| Local/remote drift | **Aligned** (`supabase migration list` — all local versions present on remote) |

## `db push` operation scope (recorded)

CLI output from the hotfix session:

```text
Applying migration 20261222103000_marketing_listings_authenticated_grants.sql...
```

**Conclusion:** Only the intended migration `20261222103000` was applied in that operation. No other pending repo migrations were applied at that time.

## Impact assessment — `20261222103000`

- **Grants only** on `marketing_listings`, `marketing_listing_images`, `marketing_listing_videos`, `marketing_listing_events` for role `authenticated`.
- **RLS unchanged.** No policy loosening. No anon grants on base tables.
- **Rollback:** Not performed (owner policy). Reverting would re-break broker marketing modules; prefer forward fix only.

## Forward policy

1. Do **not** use blanket `db push` for production.
2. Use `scripts/production-apply-sql.mjs` per migration file after review.
3. Record each production apply in this doc or Phase 10 master plan.