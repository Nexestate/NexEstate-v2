# PR #136 — דוח מסירת הקשחה (לפני שחרור)

**תאריך:** 2026-12-17  
**ענף:** `feature/sprint-e-secure-user-role-management`  
**יעד:** NexEstate בלבד (`ynpdtbgmbunntckqmcaf`) — אין migrate/deploy/merge לפרודקשן.

## HEAD SHA

יעודכן לאחר ה-push המרוכז (ראה git log בענף).

## רשימת תיקונים

1. **שער חסימה מרכזי:** `auth_uid_not_banned()` + מדיניות RESTRICTIVE על כל טבלאות `public` עם RLS (52) + `storage.objects`.
2. **`require_active_user()`** בכניסות SECURITY DEFINER plpgsql ללקוח (דילוג על helpers/ציבורי).
3. **Edge `assertAdmin` fail-closed** — רק `is_admin()`; אין fallback ל־`profiles.role`; כשל RPC → 403.
4. **הסרת overload** `admin_assign_user_role(uuid, user_role)` — חתימה אחת עם defaults.
5. **ניתוק סשנים לפי UUID** דרך `admin_force_revoke_sessions` (לא `auth.admin.signOut(userId)`).
6. **כשל חלקי** — ban/role נשמרים; `partial` + Audit + הודעת FE.
7. **הצעת Owner Principal** — מסמך בלבד, ללא מימוש מדיניות הענקת admin.

## מיפוי נתיבי גישה מוגנים

| נתיב | אכיפה |
|------|--------|
| PostgREST tables | RESTRICTIVE `ban_gate_authenticated_*` |
| Storage authenticated | RESTRICTIVE על `storage.objects` |
| RPC SECURITY DEFINER (authenticated) | `require_active_user()` + `is_admin()` בשערי admin |
| Edge `admin-manage-user` | JWT + `is_admin()` fail-closed + RPC revoke |
| Public/anon | ללא RESTRICTIVE ל־authenticated; נתיבים ציבוריים נשמרו |
| service_role / cron | RLS bypass / ללא auth.uid — נשמר |

## ראיות JWT ישן (מקומי)

`scripts/local-sprint-e-hardening-qa.mjs` — **33 PASS / 0 FAIL**:

- Broker/Buyer/Admin חסומים: קריאה עסקית ריקה, כתיבה ללא mutation, RPC `user_banned`, login/refresh חסומים, unban מחזיר גישה.
- PostgREST ישיר: קריאה `200 []`, כתיבה ללא שינוי נתון.

## Edge Runtime בפועל

`npx supabase functions serve` על `http://127.0.0.1:54421/functions/v1/admin-manage-user`:

- Broker → **403** `forbidden`
- Admin חסום (אחרי revoke) → **401** `invalid_session` (fail-closed)
- Admin תקין revoke → **200** ok + audit

## PostgREST בפועל

- חתימה יחידה ל־`admin_assign_user_role` (אין PGRST203)
- קריאה עם `p_target`+`p_role` בלבד עובדת דרך defaults

## פתרון התנגשות RPC

`DROP FUNCTION admin_assign_user_role(uuid, user_role)` — קוראים ישנים עם שני ארגומנטים ממופים לחתימה המלאה עם אותן הגנות.

## מנגנון בעלים ראשי (הצעה)

ראו `SPRINT_E_OWNER_PRINCIPAL_PROPOSAL_HE.md` — singleton UUID ב־`platform_owner_principal`, לא מייל, לא editable ע״י מנהל רגיל. **ממתין לאישור.**

## Supabase Auth — ניתוק סשנים

- `auth.admin.signOut(jwt, scope)` דורש **JWT של היעד**, לא UUID.
- מחיקת `auth.sessions` / `auth.refresh_tokens` לפי UUID — הגישה שבשימוש.
- Access JWT **אינו** מבוטל קריפטוגרפית; אכיפה מיידית דרך שערי החסימה.

## כשלים חלקיים

- `sessions_revoke_status`: `ok` | `not_needed` | `failed`
- Audit `result=partial` כאשר revoke נכשל אחרי ban/role
- FE: `adminActionFlashMessage` — הודעת אזהרה בעברית

## Residual ידוע

- Access JWT נשאר חתום עד פקיעה (מוכח מתועדת ע״י Supabase) — אבל RLS/RPC חוסמים נתונים מוגנים מיד.
- קישורי Storage חתומים שכבר הונפקו עלולים להישאר תקפים עד תום ה־TTL.
- Realtime: לא נבדק לעומק בסבב זה אם אין ערוצים עסקיים פעילים ל־JWT חסום.

## צילומי מסך

- `docs/comms-audit/assets/sprint-e/hardening-users-page.png`
- `docs/comms-audit/assets/sprint-e/hardening-ban-success.png`
- (קיימים גם users-list-dark/light מסיבוב קודם)

## Rollback בטוח

- Rollback של 63000 **לא** מבטל חסימות / לא מוחק Audit / לא משחזר תפקידים.
- אם משחזרים `is_admin()` ישן ללא ban-awareness — **פרצה**; Rollback בטוח: להשאיר `auth_uid_not_banned` + RESTRICTIVE + `require_active_user` גם אם מסירים UI/RPC של ניהול.
- אין תלות ב־62000.

## חסמים שנותרו

1. מדיניות «מנהל רגיל לא מעניק/חוסם admin» — ממתינה לאישור Owner Principal.
2. אין migrate/Edge deploy לפרודקשן (מכוון).
3. Residual JWT crypto + signed URL TTL.

## READY FOR RELEASE?

**NOT READY FOR RELEASE** — עד אישור מדיניות הבעלים + אישור migrate/deploy מפורש.

## פעולות תפעוליות

| פעולה | בוצע? |
|-------|------|
| שינוי קוד/מיגרציה מקומית | כן |
| QA מקומי + Edge HTTP | כן |
| Push לענף PR #136 | כן (מרוכז) |
| Migrate prod | לא |
| Edge deploy prod | לא |
| Merge / Production | לא |
| שינוי משתמשים אמיתיים | לא |
