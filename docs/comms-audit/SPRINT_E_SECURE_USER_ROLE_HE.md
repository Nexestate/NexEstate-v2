# סבב E — ניהול משתמשים והרשאות מאובטח

סטטוס: **Draft PR** (לא מיושם בפרודקשן). אין Migrate / Edge deploy / שינוי משתמשים אמיתיים ללא אישור בעלים.

## מקור אמת לתפקיד

| שכבה | תפקיד |
|------|--------|
| `profiles.role` | **מקור האמת** ל־UI, RLS, `is_admin()`, ניתוב |
| JWT / `app_metadata` | לא משמש כמקור אמת לתפקיד באפליקציה |
| `raw_user_meta_data.role` | רק בעת יצירת פרופיל (`handle_new_user`) — לא לסנכרון שוטף |
| `auth.users.banned_until` | מקור האמת לחסימה (ללא מערכת חסימה מקבילה) |

## מה מומש

- הקשחת `admin_assign_user_role` (סיבה, impact ack, last-admin, self-change, superadmin guard, audit)
- `admin_set_user_ban` / unban על `auth.users.banned_until` + ביטול refresh/sessions
- `is_admin()` מודע לחסימה — JWT ישן של מנהל חסום/מורד אינו עובר שערי אדמין
- טריגר `profiles_prevent_role_self_escalation` סוגר עדכון ישיר
- טבלת `admin_action_audit` (append-only)
- שדרוג `/admin/users` (חיפוש, סינון, פרטים, שינוי תפקיד, חסימה, היסטוריה)
- Edge `admin-manage-user` (verify_jwt=true) — revoke sessions משלים בלבד
- QA מקומי: `scripts/local-sprint-e-admin-users-qa.mjs`

## פרישת QA (תכנון בלבד — לא לביצוע כעת)

משתמש: `phase1.qa.admin@nexestate.co` (`bf54e99b-…`)  
Ban נוכחי עד `2026-12-24T08:38:47Z`.

1. הורדה ל־`buyer` דרך RPC (עם reason + audit)  
2. חסימה ארוכה / ללא סיום  
3. אימות `is_admin()=false` וחסימת `/admin`  
4. שמירת היסטוריה — **ללא מחיקה**

## הקשחה (PR #136 — לפני שחרור)

- שערי חסימה מרכזיים: `auth_uid_not_banned()` + מדיניות **RESTRICTIVE** על כל טבלאות public עם RLS ועל `storage.objects` (ל־`authenticated` בלבד).
- `require_active_user()` בכניסות SECURITY DEFINER plpgsql שניתנות ל־authenticated (עם רשימת דילוג לציבורי/helpers).
- Edge `assertAdmin` — fail-closed על `is_admin()` בלבד (אין fallback ל־`profiles.role`).
- הסרת overload דו־ארגומנטלי של `admin_assign_user_role` (מניעת PGRST203); חתימה אחת עם defaults.
- ניתוק סשנים: מחיקת `auth.sessions` / `auth.refresh_tokens` לפי UUID (`admin_force_revoke_sessions`). `auth.admin.signOut` הרשמי דורש JWT של היעד — לא בשימוש.
- כשל חלקי: ban/role מצליחים גם אם revoke נכשל; תוצאה `partial` + Audit + הודעת מנהל. שערי החסימה עדיין חוסמים JWT ישן.

## Owner Principal (מומש מקומית)

- טבלת singleton `platform_owner_principal` (UUID בלבד; ריקה עד Bootstrap)
- `is_owner_principal()` / Bootstrap + Transfer ב־service_role בלבד
- מנהל רגיל: Broker/Buyer; Owner בלבד: admin/superadmin + חסימה/revoke של מנהלים
- Runbook: `SPRINT_E_OWNER_PRINCIPAL_RUNBOOK_HE.md`
- **אין Bootstrap בפרודקשן בסבב זה**

## מגבלות ידועות

- Access JWT נשאר חתום עד פקיעה; אכיפה מיידית לנתונים מוגנים דרך RESTRICTIVE RLS + `require_active_user` (לא דרך ביטול קריפטוגרפי של ה־JWT).
- קישורי Storage חתומים שכבר הונפקו עלולים להישאר תקפים עד תום ה־TTL שלהם (Residual מתועד בדוח QA).
- שינוי תפקיד **אינו** מעביר בעלות על נכסים/חוזים.
- אין MFA בסבב זה.
- מדיניות «מנהל רגיל לא מעניק admin» — ממתינה לאישור מנגנון הבעלים.
