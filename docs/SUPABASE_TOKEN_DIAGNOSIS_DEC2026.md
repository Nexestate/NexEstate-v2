# אבחון אסימונים — NexEstate (ללא חשיפת ערכים)

**תאריך:** 2026-12-09

## ממצא מרכזי

אותו אסימון **קריאה בלבד** (אורך **44**, prefix **`sbp_`**) משמש בשני מקומות:

| מקור | תפקיד |
|------|--------|
| `NEXESTATE_SUPABASE_MCP_TOKEN` (משתמש Windows) | MCP `--read-only` דרך `.cursor/mcp.json` |
| `C:\Users\User\.supabase\access-token` | Supabase CLI (`supabase login`) |

בסשן Cursor Agent גם מוגדר **`SUPABASE_ACCESS_TOKEN`** (אורך 44) — לפי [תיעוד Supabase](https://supabase.com/docs/guides/cli) **משתנה הסביבה גובר על הקובץ**.

לכן:

- MCP token ≠ באג בודד; הוא **דורס** CLI אם מועתק ל-`SUPABASE_ACCESS_TOKEN` בסביבת הסוכן.
- גם בלי משתנה סביבה, הקובץ `access-token` הוא **אותו PAT read-only** → עדיין **אין** `database_write` / `edge_functions_write`.

## בדיקות שבוצעו

| בדיקה | תוצאה |
|--------|--------|
| `migration list --linked` (עם env) | 403 — `database_write` |
| `migration list` (טרמינל משנה **בלי** `SUPABASE_ACCESS_TOKEN` / `NEXESTATE_*`) | 403 — אין הרשאות endpoint |
| `functions list` (בלי env) | 403 — אין הרשאות |
| `.env.local` / `.env.example` | **אין** `SUPABASE_ACCESS_TOKEN` |
| MCP config | `.cursor/mcp.json` → `NEXESTATE_SUPABASE_MCP_TOKEN` בלבד (נכון ל-MCP) |

## מה **לא** לעשות

- לא להחליף את `NEXESTATE_SUPABASE_MCP_TOKEN` באסימון deploy (יפגע ב-MCP read-only).
- לא לשים PAT כתיבה ב-`SUPABASE_ACCESS_TOKEN` גלובלי ל-Windows (ישפיע על כל הכלים).
- לא לגעת בטוקנים של ADWRKS / Insytix.

## פתרון לסוכן Cursor (מאובטח, מקומי)

ראו **`docs/DEPLOY_CLI_SETUP_DEC2026.md`**: קובץ `supabase/.env.deploy.local` (מוחרג מ-Git) נטען רק דרך `scripts/invoke-supabase-deploy.mjs`. אסימון MCP **לא** משמש לפריסה.

## פעולה נדרשת מבעל המערכת (מפתח קיים עם הרשאות כתיבה)

אם כבר קיים **PAT שני** (או באותו חשבון עם scopes מלאים) ל-deploy:

1. פתח **PowerShell חיצוני** (לא חובה דרך Cursor Agent).
2. זמנית **ללא** override:
   ```powershell
   Remove-Item Env:SUPABASE_ACCESS_TOKEN -ErrorAction SilentlyContinue
   Remove-Item Env:NEXESTATE_SUPABASE_MCP_TOKEN -ErrorAction SilentlyContinue
   cd C:\Users\User\NexEstate-v2
   npx supabase login
   ```
   הדבק את ה-PAT שכולל **`database_write`** + **`edge_functions_write`** לפרויקט `ynpdtbgmbunntckqmcaf` (אורך טיפוסי **> 44** אם יש scopes רבים — לא את טוקן ה-MCP).
3. אמת:
   ```powershell
   npx supabase migration list --linked
   ```
   צריך להצליח **בלי** 403.
4. השאר את `NEXESTATE_SUPABASE_MCP_TOKEN` כ-read-only ל-MCP; **אל** תגדיר `SUPABASE_ACCESS_TOKEN` ברמת המשתמש ב-Windows.

לפריסות מהסוכן: הרץ פקודות Supabase deploy **מהטרמינל החיצוני** אחרי שלב 2, או הגדר משתנה **סשן בלבד** בשם ייעודי (למשל רק בחלון deploy) — לא בתיעוד כאן.

אם **אין** PAT עם כתיבה — ב-Dashboard → Access Tokens צור scoped token לפרויקט NexEstate עם הרשאות migratsions + functions (זה לא “מפתח חדש” של DB — זה הרחבת scopes ל-PAT קיים או PAT deploy ייעודי).

## Vercel

`npx vercel project ls` מציג פרויקטים תחת team **`adwrks`** — **אין** `nexestate_v2` ברשימה.

**נדרש:** `vercel login` / switch team לחשבון שמחזיק את `nexestate_v2`, או `npx vercel link` מתוך repo עם team הנכון — **בלי** לשנות פרויקטי Adwrks.

## GitHub

`gh auth switch` ל-**Nexestate** — פעיל (תוקן).