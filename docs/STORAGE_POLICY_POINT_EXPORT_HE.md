# ייצוא נקודתי — מדיניות Storage ופונקציות מושפעות

**תאריך:** 23.12.2026 16:37+  
**יעד קריאה:** Supabase `ynpdtbgmbunntckqmcaf` · `https://ynpdtbgmbunntckqmcaf.supabase.co` בלבד  
**אין סודות בקובץ זה.**

## ספירות בזמן הייצוא
- חוזים 29 · שוכרים 31 · יחידות 30 · אובייקטי Storage 12
- כל 12 האובייקטים ב-`ai-lease-imports`
- `broker-public-media`: 0 אובייקטים
- `broker_or_agency_media_is_public` לא קיימת
- `authenticated`/`anon` בלי SELECT על `broker_public_profiles` ו-`agency_public_profiles`
- ACL פרופילים: `anon=Dxtm`, `authenticated=Dxtm` (בלי SELECT/INSERT/UPDATE/DELETE)

## מדיניות `storage.objects` שיושפעו אם יוחל ה-helper

### `broker_public_media_public_read` (SELECT, anon+authenticated)
הגוף החי קורא ישירות לטבלאות הפרופיל:

```
bucket_id = 'broker-public-media'
AND (
  EXISTS (SELECT 1 FROM broker_public_profiles bpp
          WHERE bpp.user_id = broker_public_media_user_id(objects.name) AND bpp.is_published = true)
  OR EXISTS (SELECT 1 FROM agency_public_profiles ap
             WHERE ap.owner_user_id = broker_public_media_user_id(objects.name) AND ap.is_published = true)
)
```

### מדיניות ייבוא חוזים (לא משתנות בהחלת ה-helper)
- `ai_lease_imports_select_own` / `insert_own` / `update_own` / `delete_own` — תיקייה ראשונה = `auth.uid()`
- `broker_public_media_owner_rw` — בעלים לפי `broker_public_media_user_id(name)`

## פונקציות
- `broker_public_media_user_id(p_path text)` — קיימת, לא SECURITY DEFINER
- `broker_or_agency_media_is_public(text)` — לא קיימת בפרוד לפני החלה מאושרת

## החלה
`supabase/migrations-held/20261219130000_storage_policy_helper_held.sql`  
**סטטוס 23.12.2026 אחרי אישור מותנה:** לא הוחל. MCP לקריאה בלבד, PAT פריסה קיים מחזיר 401, אין סיסמת DB. בפרוד עדיין `permission denied for table broker_public_profiles`. ספירות אחרי ניסיון ההחלה: 29/31/30/12.

## Rollback מאומת במבודד
`supabase/migrations-held/20261219130000_storage_policy_helper_rollback_held.sql`  
מחזיר את גוף המדיניות הקודם ומסיר את הפונקציה. לא משנה GRANT על טבלאות הפרופיל.  
Drill מבודד 23.12.2026: 42501 לפני, קריאה אחרי helper, משתמש זר חסום, בלי GRANT SELECT, rollback מחזיר 42501.

## לא להחיל
`20261219120000_storage_profile_select_held.sql` — מחזיר DML מיותר על טבלאות הפרופיל.
