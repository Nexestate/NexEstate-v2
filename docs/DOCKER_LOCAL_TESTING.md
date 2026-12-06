# סביבת בדיקות מקומית — NexEstate

## Docker

- **מותקן ופעיל:** Docker Desktop 4.96 / Engine 29.9.1 (אומת 5.12.2026).

## חסימה שהייתה: פורט 54322

- תפוס ע"י `supabase_db_Insytix` (מחסנית מקומית **אחרת**).
- **אין** להשתמש ב-DB של Insytix לבדיקות NexEstate.

## NexEstate `supabase start`

- `supabase/config.toml` — פורטים מקומיים **54421–54427** (API 54421, DB 54422).
- `supabase start` נכשל על מיגרציות קיימות ללא baseline (`profiles` חסר לפני `20261010120000_*`).
- **פתרון זמני ל-P0:** `node scripts/run-isolated-profile-role-tests.mjs` — Postgres ב-Docker `55432`.

## הרצת בדיקות הרשאות מבודדות

```powershell
cd C:\Users\User\NexEstate-v2
node scripts/run-isolated-profile-role-tests.mjs
```

יעד: `docker://nexestate_role_test_pg` בלבד — **לא** פרודקשן.

## פעולה ידנית (אופציונלי)

להפעיל `supabase start` מלא: דורש baseline מיגרציה או יישום `schema.sql` על מכונה מקומית — **לא** בפרוד.