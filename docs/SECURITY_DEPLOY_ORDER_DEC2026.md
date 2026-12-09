# P0 Security — recommended production deploy order (no execution in this doc)

**Target only:** `ynpdtbgmbunntckqmcaf` · NexEstate · **owner executes after explicit GO**

Verify backup/PITR availability in Dashboard **before** any step — do not assume.

| Order | PR | Risk | Depends on | Artifact SHA (branch) |
|------:|-----|------|------------|---------------------|
| 1 | **#7** role guard | privilege escalation | base schema | `20261205120000_profiles_role_guard.sql` |
| 2 | **#3** notify-share idempotency | duplicate emails | #7 staging smoke | `20261205150000_notify_share_delivery_guard.sql` |
| 3 | **#49** public marketing RLS | data exposure | #28 schema awareness | `security/public-marketing-featured-rls` @ `4c10ce1` |
| 4 | **#34** infra / MCP docs | ops | — | docs package |
| 5 | **#35** notify-share Edge JWT | auth bypass | #3 migration | Edge branch per PR |
| 6 | **#36** signing/storage hardening | PDF/storage | optional pdf columns | draft signing status SQL |
| 7 | **#37** tenant vault | documents | #36 if PDF metadata | vault PR package |
| 8 | **#51** Hebrew PDF Edge | signing UX | **#36** only if `pdf_generation_*` columns deployed; else **independent** | `fix/signing-pdf-hebrew-crash` |

## READ-ONLY probes (prod)

```sql
-- Signed without PDF URL
SELECT count(*) FROM signing_links WHERE status = 'signed' AND (pdf_url IS NULL OR pdf_url = '');

-- Mistaken public marketing (adjust names post-#49)
SELECT count(*) FROM marketing_listings ml
JOIN properties p ON p.id = ml.property_id
WHERE ml.status = 'published' AND p.visibility IS DISTINCT FROM 'public';

SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version DESC LIMIT 30;
```

## Global NO-GO

- Backup/PITR not confirmed
- Project ref ≠ `ynpdtbgmbunntckqmcaf`
- `db push` without per-PR review
- Enabling `VITE_ENABLE_FINANCE_LEDGER` + `VITE_ENABLE_LEASE_RENEWAL` without atomic RPC

See also: `docs/SECURITY_DEPLOY_CHECKLIST_P49_P34_DEC2026.md`