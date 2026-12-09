# PR #34 — Production Preflight & GO / NO-GO

**Target:** Supabase `ynpdtbgmbunntckqmcaf` · **Repo `main`:** `9e00477`  
**אין להריץ migration בפרוד בשלב זה.**

---

## זיהוי גרסה

| שדה | ערך |
|-----|-----|
| PR | **#34** Role Guard |
| ענף | `security/pr7-profile-role-guard-ready` |
| **SHA (סופי)** | `3b00fb7ca43738125f9a77e622a0ba366e8ab9ec` |
| מיגרציה מיועדת **למסגרת #34 בלבד** | `20261208150000_profiles_role_guard.sql` |

---

## אימות סכימת Production (קריאה בלבד)

| מקור | תוצאה (2026-12-09) |
|------|---------------------|
| Supabase MCP | **לא זמין** — דחיית אימות MCP על ידי בעלים; נדרש SQL read-only ב-Dashboard או אישור MCP בהמשך |
| `supabase migration list --linked` / `db push --dry-run` | **נכשל 403** — חסרה הרשאת `database_write` ל-login role המקומי (צפוי ל-read-only tokens) |
| ידע מסבב קודם (MCP) | בפרוד קיימים `handle_new_user`, `claim_pending_invites`; **חסרים** `admin_assign_user_role`, trigger `profiles_prevent_role_self_escalation` |

**פעולת בעלים לפני GO:** Dashboard → SQL (read-only)：

```sql
SELECT proname, prosecdef,
       (SELECT array_agg(c) FROM unnest(p.proconfig) c) AS config
FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND proname IN ('handle_new_user','claim_pending_invites','admin_assign_user_role','profiles_prevent_role_self_escalation');

SELECT tgname FROM pg_trigger t JOIN pg_class c ON t.tgrelid = c.oid
WHERE c.relname = 'profiles' AND NOT t.tgisinternal;
```

---

## התאמה ל-`main` ובין ענפים

| בדיקה | מצב |
|--------|-----|
| merge-base `#34` ↔ `main` | `1e2ecf1` — ענף אבטחה לא ממוזג ל-`main` (מכוון) |
| שינויי DB ב-`main` @ `9e00477` | רק `20261010120000_*`, `20261017130000_*` (repo מקומי; פרוד עשוי להחזיק היסטוריה רחבה יותר) |
| קבצים נוספים על ענף #34 | מיגרציה **אחת** + docs/scripts/tests — **לא** מיגרציות #35/#36 |

---

## מיגרציות הממתינות להפעלה (לפי ענפי אבטחה/infra)

| סדר מאושר | קובץ | ענף | עם #34? |
|-----------|------|-----|---------|
| **1** | `20261208150000_profiles_role_guard.sql` | #34 | **כן — זו המיגרציה של אישור #34** |
| 2 | `20261205160000_notify_share_delivery_guard.sql` | #35 | **לא** |
| 3 | `20261208160000_rpc_signing_public_minimal.sql` | #36 | **לא** |
| 4 | מסמכי/כספת (קיימים בפרוד חלקית) | #37 | **לא** — frontend+storage policy לפי חבילה נפרדת |

**אזהרה:** `npx supabase db push --linked` על checkout של ענף #34 ינסה להחיל את **כל** הקבצים תחת `supabase/migrations/` שאינם רשומים ב-`schema_migrations` של הפרוד. במאגר הנוכחי על ענף #34 זה כולל גם את שתי המיגרציות מ-`main` אם הן חסרות בפרוד.

**דרך מבוקרת להפעלת #34 בלבד (מומלץ):**

1. Dashboard → SQL Editor → הדבק **רק** תוכן `20261208150000_profiles_role_guard.sql` מ-SHA `3b00fb7`.
2. לאחר הצלחה: `supabase migration repair --status applied 20261208150000 --linked` (דורש הרשאות מתאימות) **או** רישום ידני ב-`supabase_migrations.schema_migrations` בהתאם להנחיות Supabase — **רק אחרי אימות שם migration**.

**Dry-run:** אין dry-run אמין ללא `database_write` / MCP; אין להסתמך על `db push --dry-run` במצב הנוכחי.

---

## גיבוי והתאוששות — אימות בפועל

| שאלה | סטטוס |
|------|--------|
| PITR זמין? | **לא אומת אוטומטית** — בעלים: Dashboard → Project Settings → Database → Backups / PITR |
| גיבוי עדכני? | **לא אומת** — יש לצלם נקודת זמן / PITR לפני migration |
| גיבוי ידני לפני migration? | מומלץ: צילום לוג + שעת PITR מתועדת |
| פעולה ידנית נדרשת? | **כן** — אישור migration, OAuth smoke, אולי SQL יחיד ב-Editor |
| Forward-fix | מיגרציה מתוקנת חדשה; **אל** להסיר trigger guard ללא תוכנית |
| Rollback מסוכן | `draft/rollbacks/profiles_role_guard_rollback.sql` — **לא** להריץ בפרוד ללא החלטה; PITR לחלון לפני migration |

---

## אבטחה (סטטי מקובץ המיגרציה)

| בדיקה | מצב |
|--------|-----|
| `SECURITY DEFINER` + `search_path = public` | ✅ בפונקציות הרלוונטיות |
| `admin_assign_user_role` | REVOKE PUBLIC; GRANT `authenticated`; בודק `is_admin()` |
| `handle_new_user` | GRANT `service_role` בלבד; allowlist תפקידים (לא admin/superadmin) |
| הרשמה עצמאית | broker/buyer/… מ-metadata; לא admin |
| הזמנות | `claim_pending_invites` מעודכן; role מ-`intended_role` |
| Self-escalation | trigger + RLS UPDATE על `profiles.role` |
| משתמשים קיימים | **אין** UPDATE המוני לשורות profiles |
| מסלולים חלופיים (Storage/Edge) | **לא** משתנים ב-#34 |
| **Google OAuth E2E** | **לא נבדק** — חובה בבדיקות אחרי פריסה |

---

## בדיקות אחרי פריסה (רשימה קצרה)

1. הרשמת broker חדש → `role = broker`.
2. ניסיון שינוי role ל-admin כמשתמש רגיל → נחסם.
3. הזמנה + הרשמה → `property_shares` + claim.
4. `admin_assign_user_role` כ-admin / forbidden למשתמש רגיל.
5. דגימת 3–5 משתמשים קיימים — `role` ללא שינוי.
6. **Google OAuth** — כניסה + משתמש חדש (אם מופעל).
7. התחברות אימייל/סיסמה קיימת — ללא רגרסיה.

---

## החלטה

| | |
|--|--|
| **GO** (למסירת אישור migration לבעלים) | חבילת PR תקינה; SHA מאומת; מיגרציה יחידה מוגדרת; בדיקות מקומיות קודמות PASS; נתיב פריסה מבוקר (SQL יחיד) מתועד. |
| **NO-GO** (להרצה **עכשיו** בפרוד) | אין אישור מפורש; OAuth לא נבדק; PITR/גיבוי לא אומתו; היסטוריית `schema_migrations` בפרוד לא הושוותה; **אין** להריץ `db push --linked` עיוור. |

**סיכום:** **GO לתהליך אישור ופריסה מבוקרת** · **NO-GO להפעלה אוטומטית עד שבעלים מאשר, מאמת גיבוי, ומריץ SQL #34 בלבד.**

פקודות מלאות: `docs/PR34_DEPLOY_APPROVAL_PACKAGE.md`.