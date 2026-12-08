# Draft SQL — never auto-applied

Files here are **not** in `supabase/migrations/` and are **not** run by `supabase start`, `db push`, or CI.

Apply only on an **isolated local** stack or approved staging, never on production (`ynpdtbgmbunntckqmcaf`) without explicit owner approval.

| File | PR | Local tested (8 Dec 2026) |
|------|-----|-------------------------|
| `20261205120000_profiles_role_guard.sql` | #7 | yes — role escalation blocked |
| `20261205150000_notify_share_delivery_guard.sql` | #3 | yes — idempotency unique |
| `20261207120000_lease_renewal_rpc_prep.sql` | #21 | yes — `renew_lease_atomic` |
| `20261207120000_marketing_listings.sql` | #28 | yes — schema + unique index |
| `20261208120000_marketing_listings_rls.sql` | #28 | yes — partner isolation (drafts) |

Scripts: `scripts/local-portfolio-seed.sql`, `scripts/local-p0-integration-tests.sql`

Manual apply example (local only, after `supabase start`):

```bash
psql "$LOCAL_DB_URL" -f supabase/draft/sql/20261205120000_profiles_role_guard.sql
```