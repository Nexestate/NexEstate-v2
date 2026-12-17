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

## מגבלות ידועות

- Access token קיים עלול להישאר חתום עד פקיעה; אכיפה מיידית דרך `is_admin()` / RLS / ביטול refresh.
- שינוי תפקיד **אינו** מעביר בעלות על נכסים/חוזים.
- אין MFA בסבב זה.
