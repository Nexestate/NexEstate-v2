# rls_auto_enable — תיעוד שינוי תפעולי + סנכרון Git

**פרויקט:** `ynpdtbgmbunntckqmcaf` · **תאריך:** 17.12.2026  
**מיגרציית סנכרון:** `20261230172000_fix_rls_auto_enable_no_auth_inject.sql`

## רקע
במהלך החלת Sprint C1, `CREATE TABLE` / `ENABLE ROW LEVEL SECURITY` נכשלו עם:

`ERROR: 42501: not_authenticated`  
`CONTEXT: require_active_user() ← rls_auto_enable() ← event trigger ensure_rls`

הסיבה: מיגרציית Sprint E (`20261229163000`) הזריקה `PERFORM public.require_active_user();` גם לפונקציות `SECURITY DEFINER` שאינן מיועדות לקריאת לקוח — כולל **event trigger** `rls_auto_enable`.

## לפני (Production, שבור ל־DDL ללא JWT)
```sql
CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 ...
AS $function$
DECLARE
  cmd record;
BEGIN PERFORM public.require_active_user();
  FOR cmd IN
    SELECT * FROM pg_event_trigger_ddl_commands()
    ...
```

השפעה: Migrations / Management API כ־`postgres` (ללא `auth.uid()`) נכשלים ביצירת טבלאות ב־`public`.

## אחרי (Production נוכחי + קובץ המיגרציה לסנכרון)
```sql
CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 ...
AS $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT * FROM pg_event_trigger_ddl_commands()
    ...
```

- הוסר רק ה־`PERFORM public.require_active_user();` מתחילת event trigger.
- התנהגות זהה לגרסה ב־`pre-63000-public-schema-snippet.sql`.
- **לא** שונו: `require_active_user` עצמו, ban gates RESTRICTIVE, RPC־י Sprint E, `profiles_prevent_role_self_escalation`.

## אימות שלא נחלשו הגנות E (Production RO, 17.12.2026)
| בדיקה | תוצאה |
|--------|--------|
| `require_active_user` קיים + `admin_is_user_banned` | PASS |
| `admin_assign_user_role` / `admin_set_user_ban` / `admin_force_revoke_sessions` כוללים `require_active_user` | PASS |
| `rls_auto_enable` **ללא** `require_active_user` | PASS (מכוון) |
| RESTRICTIVE `ban_gate_%` | 53 policies |
| `profiles_prevent_role_self_escalation` | enabled |
| Owner Principal count | 1 |

## כלל לעתיד
אין להזריק `require_active_user` לפונקציות עם `RETURNS event_trigger` / triggers מערכתיים.
