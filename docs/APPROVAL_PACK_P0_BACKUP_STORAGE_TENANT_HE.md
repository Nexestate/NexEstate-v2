# חבילת אישור P0 (לאחר גיבוי + שחזור מבודד)

יישום **רק** על `ynpdtbgmbunntckqmcaf` אחרי:

1. `node scripts/backup/run-full-logical-backup.mjs`
2. `node scripts/backup/verify-backup-bundle.mjs <תיקייה>`
3. שחזור מבודד מאומת (סכימה, RLS, 29 חוזים, login בדיקה)
4. הצפנה מקומית עם `BACKUP_PASSPHRASE`

## סדר מומלץ

| שלב | פריט | קובץ / פעולה |
|-----|------|----------------|
| 1 | Storage policies helper | `supabase/migrations-held/20261219130000_storage_policy_helper_held.sql` |
| 2 | פורטל שוכרים `auth.uid()` | `supabase/migrations-held/20261219140000_tenant_auth_uid_only_held.sql` |
| 3 | מיפוי ידני `tenants.auth_user_id` | ללא שיוך גורף לפי אימייל |
| 4 | אימות Storage העלאה | ייבוא חוזה — ניסיון שמירה |
| 5 | `ai_lease_import_jobs` | רק אחרי Storage יציב |

## בדיקות לפני פרוד

- `node scripts/local-tenant-portal-auth-uid-security.mjs` (מקומי)
- שלילי: anon RPC, משתמש ללא שיוך, משתמש A לא רואה B
- גיבוי Storage קבצים (תוכנית נפרדת)

## Rollback

- פורטל: פונקציה מחזירה 0 שורות + מדיניות — ראה הערות במיגרציה
- Storage: שחזור מדיניות קודמת מהגיבוי