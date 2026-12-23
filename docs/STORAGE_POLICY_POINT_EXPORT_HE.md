# ייצוא נקודתי — מדיניות Storage ופונקציות מושפעות

**תאריך:** 23.12.2026 16:37+  
**יעד קריאה:** Supabase `ynpdtbgmbunntckqmcaf` · `https://ynpdtbgmbunntckqmcaf.supabase.co` בלבד  
**אין סודות בקובץ זה.**

## ספירות בזמן הייצוא (לפני Apply — 23.12.2026)
- חוזים 29 · שוכרים 31 · יחידות 30 · אובייקטי Storage 12
- כל 12 האובייקטים ב-`ai-lease-imports`
- `broker-public-media`: 0 אובייקטים
- `broker_or_agency_media_is_public` **לא** קיימת (לפני Apply)
- `authenticated`/`anon` בלי SELECT על `broker_public_profiles` ו-`agency_public_profiles`
- ACL פרופילים: `anon=Dxtm`, `authenticated=Dxtm` (בלי SELECT/INSERT/UPDATE/DELETE)

## מצב אחרי Apply ידני (23.12.2026 — אומת Verify + MCP קריאה)
- ספירות ללא שינוי: 29 / 31 / 30 / 12
- `broker_or_agency_media_is_public(text)` קיימת · SECURITY DEFINER · `search_path=public, pg_temp`
- EXECUTE: `anon`, `authenticated`; **לא** ל-`public`
- עדיין **אין** SELECT ישיר על טבלאות פרופיל ל-`anon`/`authenticated`
- `broker_public_media_public_read` משתמשת ב-`broker_or_agency_media_is_public(name)` (לא ב-SELECT ישיר לפרופיל)
- רישום `20261219130000` ב-`schema_migrations`: להשלים עם `record-stage1-migration.sql` אחרי UAT אפליקציה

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
- `broker_or_agency_media_is_public(text)` — **קיימת בפרוד** אחרי Apply ידני 23.12.2026

## החלה
`scripts/manual-sql-editor/stage1-storage-apply.sql` (PR #227) / `supabase/migrations-held/20261219130000_storage_policy_helper_held.sql`  
**סטטוס:** הוחל ידנית בפרוד 23.12.2026. Rollback: `scripts/manual-sql-editor/stage1-storage-rollback.sql` (מחזיר את גוף המדיניות **לפני** בסעיף למעלה).

## Rollback מאומת במבודד
`supabase/migrations-held/20261219130000_storage_policy_helper_rollback_held.sql`  
מחזיר את גוף המדיניות הקודם ומסיר את הפונקציה. לא משנה GRANT על טבלאות הפרופיל.  
Drill מבודד 23.12.2026: 42501 לפני, קריאה אחרי helper, משתמש זר חסום, בלי GRANT SELECT, rollback מחזיר 42501.

## לא להחיל
`20261219120000_storage_profile_select_held.sql` — מחזיר DML מיותר על טבלאות הפרופיל.
