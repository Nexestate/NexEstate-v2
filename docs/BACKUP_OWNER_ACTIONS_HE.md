# גיבוי פרודקשן NexEstate — מה נעשה ב-18.12 ומה נדרש עכשיו

פרויקט: **`ynpdtbgmbunntckqmcaf`** · אתר: https://www.nexestate.co

## מה הצליח ב-18.12.2026

- תיקייה: `%USERPROFILE%\NexEstate-prod-backups\2026-12-18T06-33-15`
- `verify-manifest` = **PASS** (schema + data-public + checksum).
- סקריפטים: `scripts/production-manual-backup.mjs`, `scripts/verify-backup-manifest.mjs`, `scripts/production-backup-manifest.mjs`.

## מה נכשל ב-20.12.2026 (בדיקה חוזרת)

- `node scripts/production-manual-backup.mjs` → **401 Invalid access token** על `supabase db dump`.
- המשמעות: האסימון ב-`supabase/.env.deploy.local` (או CLI login) **פג תוקף / לא תקף** — לא רק חסר `database_write`.

## הפרדת הרשאות (חשוב)

| כלי | אסימון | הרשאות |
|-----|--------|---------|
| MCP / Cursor read-only | `NEXESTATE_SUPABASE_MCP_TOKEN` (`sbp_`, ~44 תווים) | קריאה ל-MCP בלבד |
| פריסה / dump | PAT נפרד ב-`supabase/.env.deploy.local` | `database_write` (ומיגרציות), לפי הצורך `edge_functions_write` |
| **אין** לערבב | לא להגדיר PAT כתיבה ב-`SUPABASE_ACCESS_TOKEN` גלובלי ל-Windows |

מדריך מפורט שלב-אחר-שלב: **`docs/BACKUP_DASHBOARD_STEP_BY_STEP_HE.md`**.

## אפשרות א׳ — Supabase Dashboard (ללא CLI)

1. https://supabase.com/dashboard/project/ynpdtbgmbunntckqmcaf
2. **Database → Backups** (או **Settings → Infrastructure** לפי תוכנית הפרויקט).
3. הורדת גיבוי ידני / אימות ש-PITR פעיל.
4. שמירה מחוץ ל-Git: `%USERPROFILE%\NexEstate-prod-backups\<תאריך>`.

## אפשרות ב׳ — PAT חדש ל-CLI (מומלץ לסקריפטים)

1. Dashboard → **Account → Access Tokens** → Create token.
2. סמכויות: גישה לפרויקט NexEstate, כולל **`database_write`** (לא את טוקן ה-MCP).
3. ב-PowerShell **מחוץ** לסוכן (או בטרמינל נקי):
   ```powershell
   cd C:\Users\User\nx-product-completion
   # עדכן supabase/.env.deploy.local עם PAT החדש (קובץ ב-.gitignore)
   node scripts/production-manual-backup.mjs
   node scripts/verify-backup-manifest.mjs
   ```
4. הצלחה = שלושת הקבצים `schema-public-auth-storage.sql`, `roles.sql`, `data-public.sql` + manifest PASS.

## אפשרות ג׳ — PostgreSQL ישיר (pg_dump)

1. Dashboard → **Settings → Database** → connection string (URI) + סיסמת DB.
2. סיסמה **רק בכספת מקומית** — לא בצ'אט ולא ב-Git.
3. `pg_dump` לפי `docs/OWNER_RELEASE_RUNBOOK_DEC2026.md`.

## Storage (מסמכים)

- גיבוי לוגי dump **לא** כולל קבצי Storage אוטומטית.
- תכנון: `docs/backup/STORAGE_BACKUP_APPROVAL_PACK_HE.md`, `scripts/production-storage-backup-plan.mjs` — אחרי גיבוי DB מאומת.

## אחרי גיבוי מאומת

החלת חבילת אישור: `docs/APPROVAL_PACK_OWNER_HE.md` + `docs/APPROVAL_PACK_SENSITIVE_INFRA_HE.md` (מיגרציות held).