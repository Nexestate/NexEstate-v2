# Draft SQL — never auto-applied

Files here are **not** in `supabase/migrations/` and are **not** run by `supabase start`, `db push`, or CI.

Apply only on an **isolated local** stack or approved staging, never on production (`ynpdtbgmbunntckqmcaf`) without explicit owner approval.

Manual apply example (local only, after `supabase start`):

```bash
psql "$LOCAL_DB_URL" -f supabase/draft/sql/20261205120000_profiles_role_guard.sql
```