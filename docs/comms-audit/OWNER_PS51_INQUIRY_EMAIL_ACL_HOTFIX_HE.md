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

## טעינת PAT — חשוב (loader ישן ב־worktree)

ענף ה־hotfix מבוסס על `305a0e3` ולכן `scripts/lib/load-supabase-deploy-env.mjs`
עדיין מצביע על `supabase/.env.deploy.local` (לא על קובץ הבעלים). **אל תשתמשו ב־loader הזה.**

טעינה ידנית מקובץ הבעלים בלבד (תומך בשורת `sbp_…` גולמית או `SUPABASE_ACCESS_TOKEN=…`):

```powershell
$ownerEnv = "$env:USERPROFILE\.nexestate\deploy\supabase.env"
if (-not (Test-Path $ownerEnv)) { throw "Missing owner credential file: $ownerEnv" }
$token = $null
Get-Content $ownerEnv | ForEach-Object {
  $line = $_.Trim()
  if (-not $line -or $line.StartsWith('#')) { return }
  if ($line -match '^SUPABASE_ACCESS_TOKEN\s*=\s*(.+)$') {
    $token = $Matches[1].Trim().Trim('"').Trim("'")
  } elseif ($line -match '^(sbp_|eyJ)') {
    if (-not $token) { $token = $line }
  }
}
if (-not $token) { throw 'SUPABASE_ACCESS_TOKEN missing in owner file' }
$env:SUPABASE_ACCESS_TOKEN = $token
Remove-Item Env:NEXESTATE_SUPABASE_MCP_TOKEN -ErrorAction SilentlyContinue
# אל תדפיסו את הטוקן. רק אימות סוג:
if ($env:SUPABASE_ACCESS_TOKEN.StartsWith('sbp_')) { 'token_kind=sbp' } else { 'token_kind=other' }
# ודאו שאין קובץ legacy ב־worktree הזה:
Test-Path .\supabase\.env.deploy.local   # expected: False
```

## Deploy Edge בלבד (אחרי אישור)

```powershell
cd C:\Users\User\NexEstate-v2-hotfix-inquiry-email
# אחרי טעינת הטוקן למעלה — באותה סשן PowerShell:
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
