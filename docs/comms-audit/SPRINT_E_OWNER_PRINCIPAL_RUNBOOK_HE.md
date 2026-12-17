# Owner Principal — Runbook התאוששות ואתחול (תפעול)

**פרויקט:** NexEstate · Supabase `ynpdtbgmbunntckqmcaf` · דומיין `nexestate.co`  
**אין לבצע בפרודקשן ללא אישור מפורש נפרד.**

## עקרונות

- זיהוי בעלים = UUID ב־`platform_owner_principal` בלבד (לא מייל).
- Bootstrap חד־פעמי דרך `admin_bootstrap_owner_principal` — **service_role / Dashboard SQL בלבד**.
- Transfer התאוששות דרך `admin_transfer_owner_principal` — **service_role בלבד**, עם סיבה חובה.
- אין Recovery Edge ציבורי; אין secrets חדשים בסבב זה.
- Audit נשמר (`bootstrap_owner` / `transfer_owner`).

## לפני Bootstrap (פרוד — עתידי)

1. גיבוי DB / snapshot לפי נוהל ספק.
2. אימות זהות המשתמש החלופי:
   - UUID קיים ב־`auth.users` וב־`profiles`
   - `profiles.role IN ('admin','superadmin')`
   - לא חסום (`banned_until` ריק או בעבר)
3. וידוא שאין שורה ב־`platform_owner_principal`.
4. תיעוד הסיבה והמאשר.

## Bootstrap (SQL מאושר — דוגמה מבנה בלבד)

```sql
-- הרצה כ־postgres / service_role ב־SQL Editor בלבד.
-- החלף את ה־UUID רק אחרי אימות זהות ידני מחוץ לקוד המקור.
SELECT public.admin_bootstrap_owner_principal(
  '<VERIFIED_ADMIN_UUID>'::uuid,
  'prod bootstrap — ticket/approval ref'
);
```

קריאה חוזרת חייבת להיכשל ב־`owner_principal_already_set`.  
קריאה עם JWT משתמש חייבת להיכשל ב־`bootstrap_service_role_only`.

## Transfer / התאוששות

```sql
SELECT public.admin_transfer_owner_principal(
  '<VERIFIED_REPLACEMENT_ADMIN_UUID>'::uuid,
  'recovery — approval ref + verified identity'
);
```

דרישות:

- Owner כבר קיים (אחרת `owner_principal_required` — יש להשתמש ב־Bootstrap).
- המועמד מנהל פעיל ולא חסום.
- סיבה לא ריקה.
- Audit מלא; לפחות מנהל פעיל אחד נשמר במערכת (last-admin על פעולות demote/ban).

## אימות אחרי פעולה

```sql
SELECT user_id, bootstrapped_at, updated_at, note
FROM public.platform_owner_principal
WHERE id = true;

SELECT action_type, result, target_id, reason, created_at
FROM public.admin_action_audit
WHERE action_type IN ('bootstrap_owner', 'transfer_owner')
ORDER BY created_at DESC
LIMIT 5;
```

## מה אסור

- Bootstrap מ־Frontend / Edge ציבורי.
- עדכון ישיר לטבלה ע״י מנהל רגיל.
- מחיקת Audit.
- ביטול גורף של חסימות במסגרת Rollback.
- הטמעת UUID פרודקשן בקוד או במיגרציה כללית.
