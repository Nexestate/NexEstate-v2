# Reconciliation — `20261207120000` (Dec 2026)

## What happened

| Version | File in repo (now) | Recorded in `schema_migrations` | SQL executed on prod |
|---------|-------------------|--------------------------------|----------------------|
| `20261207120000` | `20261207120000_marketing_listings.sql` | **Yes** (name from repair) | Marketing tables + RLS enable |
| (collision) | `20261207120500_lease_renewal_rpc_prep.sql` (new) | **Pending sync** | Lease prep functions ran in same session via mistaken duplicate version |

Production **must not** re-run `20261207120000_marketing_listings.sql`.

## Canonical mapping (forward)

- `20261207120000` → marketing listings schema only  
- `20261207120500` → `renew_lease_atomic`, `activate_due_scheduled_leases` (idempotent `CREATE OR REPLACE`)

## Verify on prod (read-only)

```sql
SELECT to_regclass('public.marketing_listings') IS NOT NULL AS has_marketing;
SELECT proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND proname IN ('renew_lease_atomic','activate_due_scheduled_leases');
SELECT version, name FROM supabase_migrations.schema_migrations WHERE version LIKE '2026120712%';
```

## Repair remote history (only if verify shows functions exist, migration row missing)

```text
node scripts/invoke-supabase-deploy.mjs migration repair --remote=ynpdtbgmbunntckqmcaf --status applied 20261207120500 --yes
```

Run **only** after `20261207120500` SQL is confirmed present **or** applied once via `production-apply-sql.mjs` on a fresh environment.

## Local clean install (`main` after merge)

`supabase db reset` + `schema.sql` + migrations in timestamp order — both `07120000` and `07120500` apply without collision.