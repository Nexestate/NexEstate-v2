# P0 — Privilege Escalation: `profiles.role`

**Project ref:** `ynpdtbgmbunntckqmcaf` · **בדיקות פרוד:** לא בוצעו כתיבה.

## ממצאים

| וקטור | מנגנון | סטטוס | הערות |
|--------|---------|--------|--------|
| עדכון עצמי של `role` | RLS `"Users can update own profile"` — `USING (auth.uid()=id)` **ללא** `WITH CHECK` על `role` | **VERIFIED** (מדיניות + סכימה) | משתמש יכול `PATCH` role ל-`admin` אם לא חסום אחרת |
| Column grants | `information_schema.column_privileges` ל-anon/authenticated — **ריק** | **VERIFIED** | אין הגנה ברמת עמודה |
| הרשמה / OAuth metadata | `handle_new_user` בפרוד קורא `raw_user_meta_data->>'role'` | **VERIFIED** (`pg_get_functiondef`) | signup עם metadata `role=superadmin` |
| `claim_my_pending_invites` | מעלה role לפי `intended_role` בהזמנה | **VERIFIED** | מכוון; דורש הזמנה תקפה + `auth.uid()` |
| `claim_pending_invites` (trigger) | אחרי INSERT profiles | **VERIFIED** | מכוון |
| Admin detection | `is_admin()` — `profiles.role IN ('admin','superadmin')` | **VERIFIED** | תלוי שלמות `profiles.role` |

## תיקון מוכן (PR-D)

מיגרציה: `supabase/migrations/20261205120000_profiles_role_guard.sql`

- Trigger `BEFORE UPDATE` — לא-אדמין לא משנה `role`.
- `handle_new_user` — תמיד `buyer`; בלי עדכון role מ-metadata ב-`ON CONFLICT`.
- `WITH CHECK` על עדכון עצמי.
- `REVOKE EXECUTE` על `handle_new_user` מ-REST.

## בדיקות מקומיות / staging

1. הרצת מיגרציה על DB מבודד.
2. `supabase/tests/profile_role_escalation.sql` — תרחישי PATCH (חובה JWT test users).
3. הרשמה עם `options.data.role = 'admin'` — צפוי `buyer` בפרופיל.
4. claim הזמנה — role עדיין עולה מ-`intended_role`.

**אין** לבצע על משתמשי פרוד אמיתיים.

## Rollback

```sql
DROP TRIGGER IF EXISTS profiles_prevent_role_self_escalation ON public.profiles;
DROP FUNCTION IF EXISTS public.profiles_prevent_role_self_escalation();
-- Restore prior handle_new_user + policies from pg_get_functiondef backup.
```