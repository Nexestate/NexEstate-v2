# שוכרים כפולים — ניתוח ואיחוד (ללא ביצוע בפרוד)

## מקורות כפילות שזוהו בקוד

| מקור | תיאור |
|------|--------|
| **שורות סינתטיות `__unit__`** | יחידה occupied בלי `tenant_id` וללא התאמת שם לרשומת `tenants` — יוצרת שורה בלי חוזה. |
| **אותה יחידה בחוזה וב-`property_units`** | חוסם שורה כפולה (תוקן: מיזוג לפי `unit_id`). |
| **שני UUID ב-`tenants`** | שוכר ידני + שוכר מחוזה — **לא** מאוחדים אוטומטית (נכון). |
| **שוכר רב-נכסי** | בעבר `property_id` יחיד הסתיר שוכר בפילטר נכס; תוקן עם `property_ids`. |

## שאילתת מועמדים לאיחוד (staging / read-only)

הרצה **רק** בפרויקט מבודד. אין לאחד לפי שם בלבד.

```sql
-- קבוצות עם אותו טלפון מנורמל (דוגמה)
SELECT
  regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g') AS phone_norm,
  count(*) AS tenant_rows,
  array_agg(id ORDER BY created_at) AS tenant_ids,
  array_agg(left(full_name, 3) || '…' ORDER BY created_at) AS name_hints
FROM public.tenants
WHERE phone IS NOT NULL AND length(regexp_replace(phone, '[^0-9]', '', 'g')) >= 9
GROUP BY 1
HAVING count(*) > 1;
```

חזרה על אותו עיקרון ל-`email` (מנורמל lower), `company_number`, `id_number` (ת.ז / ח.פ).

## תוכנית איחוד בטוחה (דורש אישור)

1. גיבוי טבלאות: `tenants`, `leases`, `property_units`, תשלומים ומסמכים.
2. בחירת **survivor** לפי: יותר חוזים פעילים, מסמכים, `created_at` מוקדם.
3. עדכון FK: `leases.tenant_id`, `property_units.tenant_id`, תשלומים — ל-survivor.
4. שילוב `notes` / `document_files` ללא מחיקת קבצים ב-Storage.
5. סימון רשומה כפולה כ-`merged_into` (אם נוסיף עמודה בעתיד) או ארכוב — **לא** מחיקה עיוורת.
6. אימות RLS: מנהל רואה רק נכסים שלו.

## בדיקת נתונים אמיתיים — סטטוס

**BLOCKED** — אין גישת READ-ONLY ל-Supabase `ynpdtbgmbunntckqmcaf` (MCP: permission denied).

**להפעלה:** שחזור `.cursor/mcp.json` + Reload Cursor + OAuth; או `scripts/tenant-duplicate-readonly-audit.sql` ב-SQL Editor read-only.

## מצב פרוד

**לא בוצע** איחוד או מחיקה בפרודקשן.