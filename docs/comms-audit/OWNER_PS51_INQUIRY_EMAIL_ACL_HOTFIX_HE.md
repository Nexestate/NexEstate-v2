# הוראות בעלים (PowerShell 5.1) — Hotfix מייל פנייה ציבורית (Edge-only)

**שער אישור:** אין push / merge / deploy עד אישור מפורש.

**יעד:** Supabase `ynpdtbgmbunntckqmcaf` · פרויקט NexEstate · ללא שינוי DB · ללא Frontend.

**ענף מקומי:** `fix/public-inquiry-email-acl-hotfix`  
**Commit:** `07917797145f81368398692ff14cca0632b8becb`  
**בסיס:** `305a0e3b108ef481dfc0d9e0fd7d3b3df1435c1c` (main ייצור)

## מה נפרס

רק Edge Function: `notify-public-inquiry`  
אין מיגרציית SQL לתיקון המיילים.

## לפני Deploy

```powershell
cd C:\Users\User\NexEstate-v2-hotfix-inquiry-email
git rev-parse HEAD
# expected: 07917797145f81368398692ff14cca0632b8becb

Get-FileHash -Algorithm SHA256 .\supabase\functions\notify-public-inquiry\index.ts |
  ForEach-Object { $_.Hash.ToLower() }
# expected: ca4c0c370b3e1cb3c01dda3333345b425e81b5d145733768a11b1356be9c39a8
```

טעינת PAT (קובץ בעלים בלבד — לא `.env.deploy.local` בריפו):

```powershell
$env:SUPABASE_ACCESS_TOKEN = (
  Get-Content "$env:USERPROFILE\.nexestate\deploy\supabase.env" -Raw
).Trim()
# או KEY=value — השתמשו בסקריפט הטעינה המאושר אם קיים
```

## Deploy Edge בלבד (אחרי אישור)

```powershell
cd C:\Users\User\NexEstate-v2-hotfix-inquiry-email
npx supabase functions deploy notify-public-inquiry --project-ref ynpdtbgmbunntckqmcaf
npx supabase functions list --project-ref ynpdtbgmbunntckqmcaf
```

ודאו: `notify-public-inquiry` ACTIVE, `verify_jwt=true`.

## אחרי Deploy — UAT (בלי retry לפניית הבעלים הקיימת בלי אישור נפרד)

1. גלישה בסשן אנונימי (חלון פרטי) → טופס יצירת קשר → שליחה.
2. בדיקת Resend: אישור מבקר + התראת admin ל־`info@nexestate.co`.
3. התחברות בחשבון **admin** (לא broker) → `/admin/support`.

## אסור

- `db push` / SQL ייצור / מיגרציה במסגרת ה-hotfix הזה
- שינוי secrets / Resend domain
- כיבוי `verify_jwt`
- Push ל־main בלי אישור
