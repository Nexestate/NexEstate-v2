# P0 Security — owner deploy checklist (#49 public marketing RLS, #34)

**Project:** `ynpdtbgmbunntckqmcaf` · **READ-ONLY unless explicit approval per step**

## 1. Backup verification

```bash
# Supabase Dashboard → Database → Backups → confirm latest snapshot < 24h
# Or CLI (owner): supabase db dump --project-ref ynpdtbgmbunntckqmcaf -f backup-pre-p49.sql
```

## 2. READ-ONLY — mistaken featured building (prod)

```sql
-- List public marketing rows tied to managed-only properties (adjust table names per #49 migration)
SELECT ps.id, ps.property_id, p.title, p.visibility, ps.status
FROM property_unit_listings ps
JOIN properties p ON p.id = ps.property_id
WHERE ps.status = 'published'
  AND (p.visibility IS DISTINCT FROM 'public' OR p.kind = 'managed');
```

## 3. READ-ONLY — schema / migration history

```sql
SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version DESC LIMIT 20;
```

## 4. Stop conditions

- Backup older than policy window
- Any migration touching `properties`/`property_unit_listings` without staged review
- RLS policy drops `public` read without replacement tests

## 5. Deploy order (#49)

1. Apply RLS/policy migration on staging clone → run marketing Playwright
2. Prod apply during low traffic → immediate re-run READ-ONLY query §2 (expect 0 mistaken rows)

## 6. Post-deploy smoke

- Anonymous: cannot read unpublished managed unit
- Authenticated broker: can publish **unit** listing only
- Public search: returns only intended listings

## 7. Recovery

- Revert migration via forward-fix SQL prepared on branch `security/public-marketing-featured-rls` @ `4c10ce1`
- Do **not** `db push --linked` blind