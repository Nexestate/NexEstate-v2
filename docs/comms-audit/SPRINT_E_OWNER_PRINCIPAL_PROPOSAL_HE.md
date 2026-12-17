# הצעת מנגנון בעלים ראשי (Owner Principal) — לאישור בלבד

**סטטוס:** אושר ומומש מקומית ב־PR #136 (אין Bootstrap/Migrate בפרודקשן).

## מטרה

לאפשר מדיניות:

| מנהל רגיל | בעלים ראשי |
|-----------|------------|
| צפייה במשתמשים, ניהול Broker/Buyer, חסימה/ביטול למשתמשים רגילים, Audit לפי הרשאה | כל הנ״ל + ניהול מנהלים נוספים (הענקה/הסרה/חסימה), בכפוף ל־last-admin, Audit והגנות עצמיות |
| **אסור:** להעניק/להסיר admin, לחסום/לבטל חסימת מנהל, לשנות הרשאות בעלים | |

בלי ליצור תפקיד מערכת חדש (`superadmin` כבר קיים אך אינו מספיק כמזהה בעלים יחיד).

## מנגנון מוצע: `app.settings.owner_principal_id` (GUC / DB setting)

### זיהוי

- ערך יחיד: UUID של משתמש הבעלים הראשי.
- אחסון: `ALTER DATABASE ... SET app.owner_principal_id = '<uuid>'` **או** שורת קונפיג בטבלה `public.app_runtime_config` עם RLS שמונע UPDATE ממנהלים רגילים (רק `service_role` / migration).
- **לא** מבוסס מייל.
- **לא** עמודה ב־`profiles` שניתנת לעריכה ע״י מנהל רגיל.

המלצה מועדפת לפרודקשן Supabase:

```text
טבלה: public.platform_owner_principal (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),  -- singleton
  user_id uuid NOT NULL REFERENCES profiles(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid  -- null = migration/bootstrap
)
```

- RLS: אין מדיניות ל־`authenticated` על INSERT/UPDATE/DELETE.
- SELECT: או דרך `SECURITY DEFINER` `is_owner_principal()` בלבד, או SELECT מוגבל ל־`is_admin()` לקריאה בלבד.
- כתיבה: רק migration / Edge עם `service_role` / RPC `bootstrap_owner_principal` חד־פעמי עם מפתח התאוששות.

פונקציה:

```sql
is_owner_principal() → boolean
  -- auth.uid() = platform_owner_principal.user_id
  -- AND NOT banned
```

שערי מדיניות (לאחר אישור):

- `admin_assign_user_role`: הענקה/הסרה של `admin` רק אם `is_owner_principal()`.
- `admin_set_user_ban`: חסימת/ביטול חסימת משתמש עם `role IN ('admin','superadmin')` רק אם `is_owner_principal()`.
- last-admin נשאר בתוקף גם לבעלים.

### אתחול

1. Migration ראשונה: יוצרת טבלת singleton ריקה **או** עם `user_id` מהפרמטר הידוע של הבעלים (מוזן ידנית ב־SQL מאושר, לא ממייל).
2. סקריפט bootstrap חד־פעמי (local/ops): `service_role` קורא ל־`admin_bootstrap_owner_principal(p_user_id)` רק כשהטבלה ריקה / דגל `bootstrapped=false`.
3. לאחר bootstrap: הפונקציה ננעלת (`bootstrapped=true`) — קריאות נוספות נדחות אלא אם recovery.

### הגנות

- מנהל רגיל לא יכול לעדכן את שורת הבעלים (אין GRANT / אין policy).
- בעלים לא יכול להסיר את עצמו מתפקיד admin בלי last-admin + מסלול recovery נפרד.
- Audit על כל שינוי בעלים (אם ייפתח בעתיד).
- אין הסתמכות על JWT claim.

### מסלול התאוששות (אובדן גישה)

1. **מועדף:** גישת `service_role` / Dashboard SQL מאושרת ע״י בעל הפרויקט ב־Supabase → עדכון `platform_owner_principal.user_id` ל־UUID חלופי מאומת.
2. **גיבוי:** מפתח recovery חד־פעמי ב־Vault / secret (לא בקוד) שמפעיל Edge `owner-principal-recovery` עם verify נוסף — רק אם הבעלים מאשר מראש.
3. Rollback של מדיניות ההענקה: השבתת בדיקות `is_owner_principal` בשערי admin **תוך שמירה** על שערי החסימה (RESTRICTIVE + `require_active_user`) כדי לא להחזיר גישה למשתמשים חסומים.

## מה לא ייעשה לפני אישור

- שינוי `admin_assign_user_role` / `admin_set_user_ban` לפי מדיניות זו.
- הסתרת אפשרות `admin` מה־UI.
- יצירת טבלת בעלים בפרודקשן.

## שאלה לאישור בעלים

האם לאשר מנגנון singleton UUID ב־`platform_owner_principal` (ללא תפקיד חדש, ללא זיהוי במייל) כבסיס למדיניות ניהול מנהלים?
