# הוראות בעלים (PowerShell 5.1) — Deploy Edge-only: notify-public-inquiry

**יעד:** `ynpdtbgmbunntckqmcaf` · ללא SQL · ללא Frontend · ללא `20261229162000`

**Worktree:** `C:\Users\User\NexEstate-v2-hotfix-inquiry-email`  
**בסיס:** `305a0e3` · **תיקון קוד:** `0791779` · **HEAD מקומי (כולל docs):** `87cca4b`  
**SHA-256 מאושר ל־index.ts:** `ca4c0c370b3e1cb3c01dda3333345b425e81b5d145733768a11b1356be9c39a8`

הדביקו **את כל הבלוק** בסשן PowerShell 5.1 אחת (הבעלים מריץ מחוץ ל־Cursor):

```powershell
# === NexEstate Edge hotfix deploy (owner-run) ===
$ErrorActionPreference = 'Stop'
cd C:\Users\User\NexEstate-v2-hotfix-inquiry-email

# 1) Gates
$fixCommit = (git rev-parse 0791779).Trim()
if ($fixCommit -ne '07917797145f81368398692ff14cca0632b8becb') { throw "unexpected fix commit: $fixCommit" }

$hash = (Get-FileHash -Algorithm SHA256 .\supabase\functions\notify-public-inquiry\index.ts).Hash.ToLower()
if ($hash -ne 'ca4c0c370b3e1cb3c01dda3333345b425e81b5d145733768a11b1356be9c39a8') {
  throw "index.ts checksum mismatch: $hash"
}
'checksum_ok'

# 2) Owner PAT only — NEVER use scripts/lib/load-supabase-deploy-env.mjs in this worktree
if (Test-Path .\supabase\.env.deploy.local) { throw 'Refuse: legacy supabase/.env.deploy.local present' }
$ownerEnv = "$env:USERPROFILE\.nexestate\deploy\supabase.env"
if (-not (Test-Path $ownerEnv)) { throw "Missing $ownerEnv" }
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
if (-not $env:SUPABASE_ACCESS_TOKEN.StartsWith('sbp_')) { throw 'token_kind unexpected (expected sbp_)' }
'token_kind=sbp_ok'

# 3) Backup policy: Edge-only — no DB dump required for this change.
#    Optional: record timestamp for ops log.
"deploy_start=$(Get-Date -Format o)"

# 4) Deploy ONLY notify-public-inquiry
npx supabase functions deploy notify-public-inquiry --project-ref ynpdtbgmbunntckqmcaf

# 5) Verify
npx supabase functions list --project-ref ynpdtbgmbunntckqmcaf
# Expect: notify-public-inquiry ACTIVE, verify_jwt=true, version bumped

"deploy_done=$(Get-Date -Format o)"
```

לאחר הצלחה: להדביק בצ׳אט את פלט `functions list` (בלי טוקנים).

## UAT אחרי Deploy (בעלים)

1. חלון פרטי אנונימי → טופס יצירת קשר → שליחה חדשה.
2. `/admin/support` עם `viner.michael@gmail.com` — הפנייה מופיעה.
3. Resend: קבלת visitor + admin (`info@nexestate.co`) — `sent_to_provider` ≠ מסירה לתיבה.
4. אין כפילויות בלחיצה כפולה.
5. Retry לפנייה ישנה — **רק אחרי אישור נפרד**.

## אסור

- מיגרציות / `db push` / FE deploy / כיבוי `verify_jwt` / שינוי Resend domain  
- Push/merge בלי אישור נפרד לסנכרון GitHub
