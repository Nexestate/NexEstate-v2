# אבטחת פורטל שוכרים — ממצאים ו־SQL מוחזק

**יעד:** `ynpdtbgmbunntckqmcaf` · **אין apply** עד אישור בעלים  
**תאריך בדיקה:** 18.12.2026 · קריאה בלבד

## ממצאי Production (קריאה בלבד)

| נושא | ממצא |
|------|------|
| חוזים | 29 — ללא שינוי |
| שוכרים | 31 · 9 עם אימייל · 0 קבוצות אימייל כפול |
| חוזים שהסתיימו | 14 |
| `tenants.auth_user_id` | לא קיים |
| RPC `tenant_ids_for_auth_user` | קיים · SECURITY DEFINER · מתאים `profiles.email` ל־`tenants.email` בלי `email_confirmed_at` |
| RLS `tenants` / `leases` | אין מדיניות קריאה לשוכר עצמו |
| הודעות שוכר | קריאה למנהל בלבד |
| Kill switch C1 | `support_reply_send_disabled=true` |

המשמעות: התאמת אימייל בשרת כבר קיימת, אבל שוכר מחובר עדיין לא יכול לקרוא את שורת השוכר/החוזה שלו בגלל RLS. הלקוח אוכף אימייל מאומת ו־fail-closed.

## מה הלקוח עושה עכשיו

- דורש סשן + אימייל מאומת + התאמה לפרופיל.
- קורא RPC קיים; אם snapshot held עדיין לא הוחל — נופל חזרה ל־RPC הנוכחי.
- לא מציג נתוני דמו ב־Production.

## SQL מוחזק

`supabase/migrations-held/20261218120000_tenant_account_link_held.sql`

- `auth_user_id` בלי ייחודיות גלובלית (שוכר במספר נכסים)
- RPC עם אימייל מאומת + עדיפות לקישור חשבון
- snapshot לקריאה עצמית
- מדיניות SELECT לשוכר על tenants / leases / הודעות

אין להחיל בלי אישור מרוכז.
