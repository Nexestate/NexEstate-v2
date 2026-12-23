# חבילת הפעלה ידנית — Supabase SQL Editor

**יעד בלבד:** `ynpdtbgmbunntckqmcaf` · `https://ynpdtbgmbunntckqmcaf.supabase.co`  
**מקור אמת לקוד (main אחרי #225 / `b0bb454`):** `supabase/migrations-held/` ועותקים ב-`scripts/manual-sql-editor/`  
**אין** PAT · אין סיסמת Postgres · אין persist · אין `20261219120000_storage_profile_select_held.sql`

## כללי בטיחות

1. שלב אחד בכל הרצה ב-SQL Editor — **לא** לחבר את שלושת השלבים לסקריפט אחד.
2. לפני כל שלב רגיש: **ייצוא נקודתי מאומת** של המדיניות/פונקציות הרלוונטיות (למשל `docs/STORAGE_POLICY_POINT_EXPORT_HE.md`). גיבוי מסחרי מלא ושחזור מקיף — **תנאי להשקה מסחרית**, לא חובה לפני כל שינוי בפיתוח.
3. לפני כל שלב: Preflight (קריאה בלבד).
4. Apply/Rollback/Record/Unrecord: כל קובץ `*-apply.sql`, `*-rollback.sql`, `record-*.sql`, `unrecord-*.sql` עטוף ב-`BEGIN;` … `COMMIT;` — הרצה כסקריפט אחד לטרנזקציה אטומית.
5. אחרי כל שלב: Verify (קריאה בלבד), ורק אז `record-stageN-migration.sql`.
6. אם Verify נכשל: `*-rollback.sql` של אותו שלב; אם כבר רשמתם גרסה — `unrecord-stageN-migration.sql`; תיעוד הסיבה; עצירה.
7. בדיקות העלאה/הורדה Storage (סינתטי, עברית, בידוד) — **אחרי** שלב 1 מהאפליקציה. ניקוי רק קבצי בדיקה שיצרתם.
8. `VITE_ENABLE_AI_LEASE_PERSIST` נשאר **כבוי** עד אישור נפרד לכתיבה עסקית.

### `is_admin()` בטבלת ההיסטוריה (שלב 2)

מדיניות `lease_rental_history_select_own` משתמשת ב-`manager_id = auth.uid() OR public.is_admin()` — **אותו שער** כמו `public.is_admin()` הקיים (admin/superadmin, ban-aware, SECURITY DEFINER). זה תואם למדיניות `Admins full access leases` על `leases` ואינו פותח קריאה צולבת בין חשבונות broker. אין INSERT/UPDATE/DELETE ללקוח; כתיבה רק דרך RPC מאומת.

## תיעוד מיגרציות ידניות (מניעת פער בהיסטוריה)

Supabase שומר גרסאות ב-`supabase_migrations.schema_migrations` (`version` text PK, `name` text).

לאחר כל שלב שעבר Verify:

1. הריצו את `scripts/manual-sql-editor/record-stageN-migration.sql` (INSERT עם `ON CONFLICT DO NOTHING`).
2. ודאו בשאילתה:
   ```sql
   SELECT version, name FROM supabase_migrations.schema_migrations
   WHERE version IN ('20261219130000','20261223160000','20261223170000')
   ORDER BY version;
   ```
3. בגיט (בלי סודות): הוסיפו שורה ליומן בסוף מסמך זה או ב-`docs/MANUAL_SQL_APPLY_LOG.md` עם תאריך, שלב, מפעיל, תוצאת Verify, ספירות 29/31/30.
4. **אל** תעתיקו את קבצי ה-held ל-`supabase/migrations/` עד גל פריסה מאושר — אחרת `supabase db push` עלול לנסות להחיל שוב. הגרסאות ב-`schema_migrations` מסמנות שהפרוד כבר מיושר.
5. אם בעתיד תעבירו לקובץ רשמי ב-`supabase/migrations/`, השתמשו **באותם מזהי version** (`20261219130000` וכו'). CLI ידלג על ההחלה אם השורה כבר ב-`schema_migrations` — **אל** תמחקו את השורה אלא אם ביצעתם rollback מלא לשלב.
6. **Rollback אחרי רישום:** הריצו `unrecord-stageN-migration.sql` (מוחק רק metadata). סדר מומלץ: rollback אובייקטים → unrecord → Verify שאין שורת version.
7. אין להחיל שוב את אותו `*-apply.sql` אם `record` כבר בוצע — Preflight אמור להראות שה-helper/טבלה כבר קיימים.

---

## שלב 1 — Storage policy helper

| שלב | קובץ |
|-----|------|
| Preflight | `scripts/manual-sql-editor/stage1-storage-preflight.sql` |
| Apply | `scripts/manual-sql-editor/stage1-storage-apply.sql` |
| Verify | `scripts/manual-sql-editor/stage1-storage-verify.sql` |
| Rollback | `scripts/manual-sql-editor/stage1-storage-rollback.sql` |
| רישום מיגרציה | `scripts/manual-sql-editor/record-stage1-migration.sql` |

מקור זהה: `supabase/migrations-held/20261219130000_storage_policy_helper_held.sql`

### תוכן מלא — Apply (שלב 1)

```sql
CREATE OR REPLACE FUNCTION public.broker_or_agency_media_is_public(p_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.broker_public_profiles bpp
    WHERE bpp.user_id = public.broker_public_media_user_id(p_name)
      AND bpp.is_published = true
  )
  OR EXISTS (
    SELECT 1
    FROM public.agency_public_profiles ap
    WHERE ap.owner_user_id = public.broker_public_media_user_id(p_name)
      AND ap.is_published = true
  );
$$;

REVOKE ALL ON FUNCTION public.broker_or_agency_media_is_public(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.broker_or_agency_media_is_public(text) TO anon, authenticated;

DROP POLICY IF EXISTS broker_public_media_public_read ON storage.objects;
CREATE POLICY broker_public_media_public_read ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (
    bucket_id = 'broker-public-media'
    AND public.broker_or_agency_media_is_public(name)
  );
```

### תוכן מלא — Rollback (שלב 1)

```sql
DROP POLICY IF EXISTS broker_public_media_public_read ON storage.objects;
CREATE POLICY broker_public_media_public_read ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (
    bucket_id = 'broker-public-media'
    AND (
      EXISTS (
        SELECT 1 FROM public.broker_public_profiles bpp
        WHERE bpp.user_id = public.broker_public_media_user_id(name) AND bpp.is_published = true
      )
      OR EXISTS (
        SELECT 1 FROM public.agency_public_profiles ap
        WHERE ap.owner_user_id = public.broker_public_media_user_id(name) AND ap.is_published = true
      )
    )
  );

REVOKE ALL ON FUNCTION public.broker_or_agency_media_is_public(text) FROM PUBLIC;
DROP FUNCTION IF EXISTS public.broker_or_agency_media_is_public(text);
```

---

## שלב 2 — טבלת `lease_rental_history`

| שלב | קובץ |
|-----|------|
| Preflight | `scripts/manual-sql-editor/stage2-history-preflight.sql` |
| Apply | `scripts/manual-sql-editor/stage2-history-apply.sql` |
| Verify | `scripts/manual-sql-editor/stage2-history-verify.sql` |
| Rollback | `scripts/manual-sql-editor/stage2-history-rollback.sql` |
| רישום מיגרציה | `scripts/manual-sql-editor/record-stage2-migration.sql` |

מקור זהה: `supabase/migrations-held/20261223160000_lease_rental_history_held.sql`

**תוכן מלא:** הקובץ `stage2-history-apply.sql` (82 שורות) — העתקה מלאה מה-held, ללא שינוי. אין INSERT policy ללקוח; רק SELECT ל-`authenticated`; RPC יכתוב היסטוריה כ-SECURITY DEFINER.

**Rollback:** `stage2-history-rollback.sql` — מוחק טבלה וטריגר בלבד. אם נוצרו שורות היסטוריה, ייצאו לפני rollback.

---

## שלב 3 — RPC אטומי (persist / תיקון / הפעלת עתידי)

**דרישה:** שלב 2 הוחל ועבר Verify.

| שלב | קובץ |
|-----|------|
| Preflight | `scripts/manual-sql-editor/stage3-atomic-rpc-preflight.sql` |
| Apply | `scripts/manual-sql-editor/stage3-atomic-rpc-apply.sql` |
| Verify | `scripts/manual-sql-editor/stage3-atomic-rpc-verify.sql` |
| Rollback | `scripts/manual-sql-editor/stage3-atomic-rpc-rollback.sql` |
| רישום מיגרציה | `scripts/manual-sql-editor/record-stage3-migration.sql` |

מקור זהה: `supabase/migrations-held/20261223170000_lease_import_atomic_rpc_held.sql`

**תוכן מלא:** הקובץ `stage3-atomic-rpc-apply.sql` (473 שורות) — כולל:

- `apply_lease_import_atomic(jsonb)`
- `correct_lease_import_atomic(uuid, text, boolean)`
- `activate_due_future_lease_atomic(uuid, boolean)`
- REVOKE מ-`anon`/`PUBLIC`, GRANT EXECUTE ל-`authenticated` בלבד

**Rollback:** `stage3-atomic-rpc-rollback.sql` — מסיר את שלוש הפונקציות. **לא** מבטל שורות שכבר נשמרו בחוזים/היסטוריה. לפני rollback השתמשו ב-`correct_lease_import_atomic` אם נדרש תיקון עסקי.

---

## יומן הפעלה ידנית (מלאו אחרי כל שלב)

| תאריך | שלב | מפעיל | Verify | ספירות (חוזים/שוכרים/יחידות/Storage) | הערות |
|-------|-----|--------|--------|----------------------------------------|--------|
| | 1 Storage | | | | |
| | 2 History | | | | |
| | 3 RPC | | | | |

---

## אחרי ההפעלה (ללא persist)

- האפליקציה תזהה `lease_rental_history` ותציג מקור DB בפאנלים.
- `persistLeaseImportIfEnabled` עדיין **לא** כותב עד `VITE_ENABLE_AI_LEASE_PERSIST=true`.
- ייבוא חוזה אמיתי לפרוד — רק אחרי אישור מפורש נפרד.