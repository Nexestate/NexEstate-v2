# אישור P0 — פורטל שוכרים (`auth.uid()` בלבד)

מיגרציה מוחזקת: `supabase/migrations-held/20261219140000_tenant_auth_uid_only_held.sql`

## מצב פרודקשן (לפני החלה)

- `tenant_ids_for_auth_user` עלול להתאים לפי אימייל — **לא מספיק** לבידוד.
- Frontend לא קורא ל-RPC הישן — **לא מבטל** קריאה ישירה עם JWT.

## בדיקות מקומיות (לפני אישור)

```powershell
docker ps # supabase_db_nexestate-v2
node scripts/local-tenant-portal-auth-uid-security.mjs
```

הסקריפט מחיל את מיגרציית `auth_uid_only` על DB מקומי ומוודא:

- RPC משתמש ב-`auth_user_id` + `auth.uid()` בלבד (ללא אימייל).
- `anon` לא מריץ RPC.
- ללא JWT — 0 שורות.
- מדיניות `tenants_select_self` / `leases_select_tenant` קיימות.

## בדיקות חובה בפרוד אחרי גיבוי (ידני / staging)

| בדיקה | צפוי |
|--------|------|
| משתמש A עם `auth_user_id` לשוכר 1 | רואה רק שוכר 1 |
| משתמש B עם `auth_user_id` לשוכר 2 | לא רואה נתוני A |
| משתמש ללא `auth_user_id` | אין גישה לנתוני שוכר |
| אנונימי + `supabase.rpc('tenant_ids_for_auth_user')` | נדחה |
| שוכר חסום / מושבת | אין גישה (לפי מדיניות profiles) |

**אין** שיוך גורף לפי אימייל.

## Rollback

ראה הערות Rollback בקובץ המיגרציה — לא מחזיר התאמת אימייל.

## חבילת אישור משולבת (אחרי גיבוי מאומת)

1. החלת מיגרציה זו בלבד (או עם Storage helper באותו חלון תחזוקה).
2. מיפוי ידני של `tenants.auth_user_id` לשוכרים קיימים שאושרו.
3. ניטור שגיאות פורטל 24 שעות.