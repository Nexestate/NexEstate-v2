# חבילת אישור פריסה — PR #34 Role Guard (פריסה ראשונה)

**אין לבצע לפני אישור מפורש של בעל המערכת.**  
**Supabase Production:** `ynpdtbgmbunntckqmcaf` (קריאה בלבד עד אישור).

---

## זיהוי גרסה

| שדה | ערך |
|-----|-----|
| **ענף** | `security/pr7-profile-role-guard-ready` |
| **SHA סופי** | `3b00fb7ca43738125f9a77e622a0ba366e8ab9ec` |
| **מיגרציה (יחידה)** | `supabase/migrations/20261208150000_profiles_role_guard.sql` |
| **Rollback (לא מיישמים בפרוד ללא אישור)** | `supabase/draft/rollbacks/profiles_role_guard_rollback.sql` |
| **תאימות `main`** | merge-base `1e2ecf1` — שינויי DB בלבד בענף (אין תלות ב-frontend `main` @ `9e00477`) |

---

## מה המיגרציה עושה (סיכום)

1. **Trigger** `profiles_prevent_role_self_escalation` — מונע שינוי `role` ע״י לא-admin (כולל self).
2. **`handle_new_user`** — allowlist תפקידים בהרשמה: broker, developer, owner, buyer, investor, manager, receiver, partner (לא admin/superadmin).
3. **`claim_pending_invites`** — מעודכן; לוגיקת הזמנות + שדרוג role מ-intended_role.
4. **RLS `profiles` UPDATE** — משתמש רגיל לא יכול לשנות `role` בשורה שלו; admin דרך `is_admin()`.
5. **`admin_assign_user_role(uuid, user_role)`** — SECURITY DEFINER, `search_path=public`, EXECUTE ל-`authenticated` בלבד (בודק `is_admin()` פנימית).

### אימות אבטחה בקובץ (מקומי — לחזור אחרי שינוי)

| בדיקה | מצב בקובץ |
|--------|-----------|
| SECURITY DEFINER + `SET search_path = public` | ✅ ב-functions הרלוונטיות |
| `admin_assign_user_role` — REVOKE PUBLIC, GRANT authenticated | ✅ |
| `handle_new_user` — GRANT service_role בלבד | ✅ |
| אין GRANT anon על admin RPC | ✅ |

---

## Production לפני פריסה (MCP read-only, 2026-12-09)

| אובייקט | פרוד |
|---------|------|
| `handle_new_user` | **יש** (SECURITY DEFINER, search_path=public) |
| `claim_pending_invites` | **יש** |
| `on_profile_claim_invites` (trigger) | **יש** |
| `profiles_prevent_role_self_escalation` | **אין** |
| `admin_assign_user_role` | **אין** |
| מדיניות UPDATE מחמירה ל-role | **אין** (גרסת פרוד) |

**משתמשים קיימים:** המיגרציה **אינה** מעדכנת שורות `profiles` באופן המוני — רק מגבילה שינוי role בעתיד ומחמירה הרשמה/עדכון.

**Google OAuth E2E:** **טרם נבדק** מקומית או בפרוד. נדרש **אימות מבוקר בפרוד** אחרי פריסה (login OAuth + הרשמה + הזמנה).

---

## בדיקות מקומיות שכבר עברו (ללא rerun)

- `scripts/local-stack-integration.mjs` — 15/15  
- `scripts/local-stack-integration-extended.mjs` — `pr34_claim_pending_invites` PASS  

---

## גיבוי (זמין בפועל)

- **Supabase Dashboard → Database → Backups / PITR** לפרויקט `ynpdtbgmbunntckqmcaf` (לפי תוכנית המנוי).
- לפני migration: **נקודת שחזור מתועדת** (שעת PITR / snapshot ידני אם קיים).

---

## פקודות פריסה (לבעלים — אחרי אישור בלבד)

**יעד:** `ynpdtbgmbunntckqmcaf` · **אין** לפרוס מ-repo אחר.

```bash
cd /path/to/NexEstate-v2
git fetch origin
git checkout 3b00fb7ca43738125f9a77e622a0ba366e8ab9ec
# או merge ענף security/pr7-profile-role-guard-ready לאחר review

npx supabase link --project-ref ynpdtbgmbunntckqmcaf   # אם לא מקושר — אימות ידני של ref

npx supabase db push --linked
# חלופה: להחיל רק הקובץ דרך SQL Editor (אותו תוכן כמו 20261208150000_profiles_role_guard.sql)
```

**Edge / Storage / Auth settings:** אין בשלב זה.

---

## אימות אחרי פריסה (מבוקר)

1. **הרשמת broker חדש** (אימייל בדיקה) — `profiles.role = broker`, לא admin.  
2. **ניסיון self-escalation** (עדכון role ל-admin כמשתמש רגיל) — **נחסם** (role נשאר).  
3. **הזמנה + claim** — שורת `property_shares` נוצרת.  
4. **`admin_assign_user_role`** — רק כ-admin מחובר; משתמש אחר מקבל forbidden.  
5. **Google OAuth** — כניסה + משתמש חדש (אם מופעל) — **חובה** בחלון תחזוקה.  
6. **משתמשים קיימים** — דגימת 3–5 פרופילים: `role` לא השתנה ללא פעולת admin.

שאילתות בקרה (read-only, Dashboard SQL):

```sql
SELECT tgname FROM pg_trigger t JOIN pg_class c ON t.tgrelid = c.oid
WHERE c.relname = 'profiles' AND NOT t.tgisinternal;

SELECT proname FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public' AND proname = 'admin_assign_user_role';
```

---

## תנאי עצירה (עצור ו-forward-fix, לא rollback מסוכן)

- הרשמה נכשלת באופן מסיבי (auth.users ללא profiles).  
- OAuth חדש לא יוצר profile.  
- כל משתמש יכול לקבל admin.  
- הזמנות לא נסגרות / shares לא נוצרים.

---

## Rollback בטוח

1. **לא** להסיר את trigger המניע escalation כשגרה.  
2. Forward-fix migration מתוקן; אם חייבים שחזור DB — **PITR בלבד** לנקודה לפני migration (עלויות/השלכות עסקיות — החלטת בעלים).  
3. קובץ טיוטה `profiles_role_guard_rollback.sql` — **לא** להריץ אוטומטית; רק אם מאושר ונבדק ב-local.

---

## תלות #35 / #36

- **#35 / #36** אינם חובה לפני #34.  
- מומלץ לפרוס **#34 ראשון**, לאחר מכן OAuth smoke, ואז #35 (DB+Edge) ו-#36.

---

## סטטוס

| תווית | ערך |
|-------|-----|
| LOCAL TESTED | ✅ |
| READY FOR PRODUCTION APPROVAL | ✅ |
| DEPLOYED | ❌ (ממתין לאישורך) |
| Google OAuth | **לא מאומת** |