# אישורי Deploy — קובץ בעלים (מחוץ לריפו)

**מיקום:** `%USERPROFILE%\.nexestate\deploy\supabase.env`  
**אין** להעתיק טוקנים ל־Git / ל־`supabase/.env.deploy.local`.

## פורמטים נתמכים

```text
SUPABASE_ACCESS_TOKEN=sbp_your_scoped_pat
```

או שורה בודדת:

```text
sbp_your_scoped_pat
```

## טעינה

`scripts/lib/load-supabase-deploy-env.mjs` (גיבוי / apply SQL / Edge wrappers):

1. אם `SUPABASE_ACCESS_TOKEN` כבר ב־env (PowerShell) — משתמשים בו.
2. אחרת — קוראים את קובץ הבעלים למעלה.
3. **לא** קוראים `supabase/.env.deploy.local` (לא דורסים טוקן תקף בטוקן פג מהריפו).

## אימות (PowerShell 5.1)

```powershell
#Requires -Version 5.1
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath 'C:\Users\User\NexEstate-v2'
# אין צורך להעתיק ל־env — ה־Node loader קורא את הקובץ:
node .\scripts\verify-supabase-deploy-access.mjs
if ($LASTEXITCODE -ne 0) { throw 'deploy access failed' }
Write-Host 'PASS deploy credential loader'
```

עטיפות: `production-manual-backup.mjs` · `production-apply-sql.mjs` · `invoke-supabase-deploy.mjs`.
