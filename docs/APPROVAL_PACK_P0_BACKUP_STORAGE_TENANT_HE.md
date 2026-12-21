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

## אימות חי — 21.12.2026 (קריאה בלבד, ללא שינוי)

מפתח anon ציבורי (מהבאנדל), יעד `ynpdtbgmbunntckqmcaf`:

| בקשה | תוצאה |
|------|--------|
| `POST /storage/v1/object/list/broker-public-media` | 400 · `permission denied for table broker_public_profiles` |
| `POST /storage/v1/object/list/ai-lease-imports` | 400 · אותה שגיאה |

המסקנה: Postgres בודק את כל מדיניות ה-SELECT על `storage.objects`. לכן גם bucket פרטי נכשל בגלל `broker_public_media_public_read`. התיקון המוחזק לא נותן הרשאות לטבלאות. הוא מעביר את הבדיקה לפונקציה `SECURITY DEFINER` צרה שמחזירה boolean בלבד.

## בדיקות אחרי החלה (חובה, לפי הסדר)

| # | בדיקה | צפוי |
|---|--------|------|
| 1 | anon `object/list/broker-public-media` | 200; רק קבצים של פרופילים מפורסמים |
| 2 | anon `object/list/ai-lease-imports` | 200 עם רשימה ריקה, או 4xx ללא שגיאת `broker_public_profiles` |
| 3 | משתמש A מעלה PDF ל-`ai-lease-imports/{A}/…` (כולל שם קובץ בעברית) | הצלחה |
| 4 | משתמש A מוריד את הקובץ | הצלחה, אותו hash |
| 5 | משתמש B מנסה להוריד/לרשום את הקובץ של A | נדחה |
| 6 | anon מנסה להוריד את הקובץ של A | נדחה |
| 7 | שמירה חוזרת של אותה טיוטה ("נסה לשמור שוב") בלי OCR | הצלחה, ללא כפילות |
| 8 | פרופיל מתווך לא מפורסם — מדיה | anon נדחה |
| 9 | `SELECT` ישיר של anon/authenticated על `broker_public_profiles` | עדיין נדחה (אין הרחבה) |

## פעולות נדרשות מהבעלים (לא ניתן לבצע ללא גישה)

1. להריץ גיבוי לוגי מלא ולאמת אותו (`scripts/backup/*`, ראו `BACKUP_OWNER_ACTIONS_HE.md`). נדרש URI ישיר `:5432` ב-`.env.backup.local` ו-`pg_dump` ב-PATH.
2. לגבות קבצי Storage (רשימת buckets + הורדה) לפי `docs/backup/STORAGE_BACKUP_APPROVAL_PACK_HE.md`.
3. לבצע שחזור מבודד ולאשר: סכימה, RLS, 29 החוזים, התחברות בדיקה.
4. לאשר בכתב: "מאשר החלת `20261219130000` על `ynpdtbgmbunntckqmcaf`".
5. פורטל שוכרים (`20261219140000`): אישור נפרד, רק אחרי שלב 4. השיוך לפי `auth.uid()` בלבד ולא לפי אימייל.

עד אז Storage בפרוד נשאר שבור. ייבוא החוזים ממשיך לעבוד מקומית, והמסמך נשמר בדפדפן בלבד.

## Rollback

- פורטל: פונקציה מחזירה 0 שורות + מדיניות — ראה הערות במיגרציה
- Storage: שחזור מדיניות קודמת מהגיבוי