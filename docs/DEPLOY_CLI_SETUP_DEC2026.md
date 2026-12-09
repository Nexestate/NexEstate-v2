# NexEstate — חיבור Deployment CLI לסוכן (ללא MCP)

**פרויקט:** `ynpdtbgmbunntckqmcaf` בלבד.

## למה

Cursor Agent **לא יורש** את `SUPABASE_ACCESS_TOKEN` מהטרמינל שלך. בנוסף, סביבת הסוכן עלולה להגדיר אסימון MCP לקריאה בלבד — הוא **גובר** על `supabase login` לפי תיעוד Supabase.

## היכן להכניס את אסימון ה-Deployment

1. העתק את הקובץ לדוגמה:
   - **מ:** `supabase/.env.deploy.local.example`
   - **ל:** `supabase/.env.deploy.local`  
     (אותה תיקייה; הקובץ **מוחרג מ-Git**)

2. פתח `supabase/.env.deploy.local` בעורך מקומי.

3. בשורה:
   ```env
   SUPABASE_ACCESS_TOKEN=
   ```
   הדבק **מיד אחרי הסימן `=`** את ה-PAT לפריסה (scoped ל-NexEstate) — **בשורה אחת**, בלי רווחים מיותרים.

4. שמור את הקובץ.

5. (מומלץ ב-Windows) הגבלת גישה לקובץ — PowerShell **מחוץ** ל-repo:
   ```powershell
   cd C:\Users\User\NexEstate-v2
   icacls supabase\.env.deploy.local /inheritance:r /grant:r "$($env:USERNAME):(R)"
   ```

6. אימות (לא מדפיס אסימון):
   ```powershell
   node scripts/verify-supabase-deploy-access.mjs
   ```

## מה נטען ומתי

| מקור | נטען? |
|------|--------|
| `supabase/.env.deploy.local` | **רק** דרך `scripts/invoke-supabase-deploy.mjs` / `verify-supabase-deploy-access.mjs` / גיבוי |
| `NEXESTATE_SUPABASE_MCP_TOKEN` | **מוסר** מתהליך ה-CLI בזמן הרצת הסקריפטים האלה |
| `.env.local` / Vite | **לא** קוראים את קובץ ה-deploy |
| MCP Supabase | **לא בשימוש** לפריסה |

## פקודות פרוד (תמיד דרך העוטף)

```powershell
node scripts/invoke-supabase-deploy.mjs migration list --remote=ynpdtbgmbunntckqmcaf
node scripts/invoke-supabase-deploy.mjs functions list --remote=ynpdtbgmbunntckqmcaf
node scripts/invoke-supabase-deploy.mjs functions deploy notify-share --remote=ynpdtbgmbunntckqmcaf --yes
# או:
.\scripts\invoke-supabase-deploy.ps1 migration list --linked
```

גיבוי ידני (אחרי אימות):

```powershell
node scripts/production-manual-backup.mjs
```

## מה לא לעשות

- לא לשים את PAT deploy ב-`NEXESTATE_SUPABASE_MCP_TOKEN` או ב-MCP config.
- לא לשים PAT deploy ב-`SUPABASE_ACCESS_TOKEN` גלובלי ב-Windows.
- לא לעשות commit ל-`supabase/.env.deploy.local`.