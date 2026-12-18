# Rollback — הפעלת תשתיות 2026-12-18

יעד: Supabase `ynpdtbgmbunntckqmcaf` בלבד.

## עיקרון

אחרי השחרור ייווצרו נתונים עסקיים חדשים (קריאות שירות, ספקים, העדפות, קבצי ייבוא).  
**אין למחוק טבלאות, buckets או שורות שנוצרו אחרי השחרור.**

## פעולה מותרת

1. לכבות את המודולים בממשק (feature flags / הסתרת תפריט).
2. `REVOKE INSERT, UPDATE, DELETE` על הטבלאות החדשות מ־`authenticated` אם צריך לעצור כתיבות.
3. להשאיר `SELECT` לקריאה בלבד עד החלטת בעלים.

## אסור

- `DROP TABLE` על `service_requests`, `vendors`, `finance_automation_prefs`, `notification_preferences`, `notification_emit_audit`
- מחיקת קבצים מ־bucket `ai-lease-imports`
- שינוי או מחיקה של 29 החוזים הקיימים
- החלת מיגרציה 62000

## נקודת שחזור

גיבוי לוגי מאומת: `%USERPROFILE%\NexEstate-prod-backups\2026-12-18T06-33-15`  
שחזור מבודד ל־`backup_verify_20261218` הצליח לסכימה+נתונים ציבוריים.  
קבצי Storage **לא** נכללו בגיבוי הלוגי. PITR כבוי. רשימת גיבויי פלטפורמה ריקה.
