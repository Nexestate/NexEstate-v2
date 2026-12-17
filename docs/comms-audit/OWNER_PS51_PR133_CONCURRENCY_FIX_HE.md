# PR #133 — Forward-fix concurrency (בעלים בלבד)

**אין להריץ מתוך Cursor Agent.**  
**יעד:** `ynpdtbgmbunntckqmcaf`  
**RC יעודכן אחרי push** — ראו טבלת SHA בצ׳אט / `git rev-parse` על הענף.  
**מיגרציה שכבר הוחלה:** `20261229160000` — **לא** לגעת / לא להריץ מחדש.  
**Forward-fix:** `20261229161000_public_inquiry_email_claim_retry_stale_guard.sql`  
**סדר:** Backup → apply `20261229161000` → SQL Editor verify → Edge `notify-public-inquiry` → מיזוג FE → בדיקת מייל אחת.

| ארטיפקט | SHA-256 (lowercase) |
|---------|---------------------|
| `…/20261229161000_public_inquiry_email_claim_retry_stale_guard.sql` | `a0959ff822a5f6417c64104012b3decbcd879496d315e20b35a2e49ad0be5e14` |
| `notify-public-inquiry/index.ts` | `66d0e55cbf781e8363b0081a91298b49b32c92e83a525a990c9a2ea341ca6f40` |
| `_shared/resend.ts` | `b18e45adae8e1fa7188fb779392728cd41dd7f25790dbfa90ccd0c0ef1232c83` |

---

## 0) אימות קבצים (בלי `git checkout`)

```powershell
#Requires -Version 5.1
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath 'C:\Users\User\NexEstate-v2'
git fetch origin
$rc = (git rev-parse origin/fix/comms-inquiry-admin-uat).Trim()
Write-Host "RC=$rc"
git diff --exit-code $rc -- `
  supabase/migrations/20261229161000_public_inquiry_email_claim_retry_stale_guard.sql `
  supabase/functions/notify-public-inquiry/index.ts `
  supabase/functions/_shared/resend.ts
if ($LASTEXITCODE -ne 0) { throw 'Working tree differs from RC artifacts' }

$mig = 'supabase\migrations\20261229161000_public_inquiry_email_claim_retry_stale_guard.sql'
$edge = 'supabase\functions\notify-public-inquiry\index.ts'
$resend = 'supabase\functions\_shared\resend.ts'
$migHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $mig).Hash.ToLowerInvariant()
$edgeHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $edge).Hash.ToLowerInvariant()
$resendHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $resend).Hash.ToLowerInvariant()
if ($migHash -ne 'a0959ff822a5f6417c64104012b3decbcd879496d315e20b35a2e49ad0be5e14') { throw "mig mismatch $migHash" }
if ($edgeHash -ne '66d0e55cbf781e8363b0081a91298b49b32c92e83a525a990c9a2ea341ca6f40') { throw "edge mismatch $edgeHash" }
if ($resendHash -ne 'b18e45adae8e1fa7188fb779392728cd41dd7f25790dbfa90ccd0c0ef1232c83') { throw "resend mismatch $resendHash" }
Write-Host 'PASS RC artifact checksums'
```

---

## 1) גיבוי טרי

```powershell
#Requires -Version 5.1
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath 'C:\Users\User\NexEstate-v2'
Get-Content -LiteralPath "$env:USERPROFILE\.nexestate\deploy\supabase.env" | ForEach-Object {
  if ($_ -match '^\s*SUPABASE_ACCESS_TOKEN\s*=\s*(.+)\s*$') {
    $env:SUPABASE_ACCESS_TOKEN = $Matches[1].Trim().Trim('"').Trim("'")
  }
}
npx supabase projects list -o json | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Credential invalid' }
node .\scripts\production-manual-backup.mjs
$latest = Get-ChildItem (Join-Path $env:USERPROFILE 'NexEstate-prod-backups') -Directory |
  Sort-Object Name -Descending | Select-Object -First 1
node .\scripts\verify-backup-artifacts.mjs $latest.Name
Write-Host 'PASS backup'
```

---

## 2) Apply forward-fix `20261229161000`

```powershell
#Requires -Version 5.1
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath 'C:\Users\User\NexEstate-v2'

$mig = Join-Path (Get-Location) 'supabase\migrations\20261229161000_public_inquiry_email_claim_retry_stale_guard.sql'
$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $mig).Hash.ToLowerInvariant()
if ($hash -ne 'a0959ff822a5f6417c64104012b3decbcd879496d315e20b35a2e49ad0be5e14') { throw "Checksum mismatch: $hash" }

Get-Content -LiteralPath "$env:USERPROFILE\.nexestate\deploy\supabase.env" | ForEach-Object {
  if ($_ -match '^\s*SUPABASE_ACCESS_TOKEN\s*=\s*(.+)\s*$') {
    $env:SUPABASE_ACCESS_TOKEN = $Matches[1].Trim().Trim('"').Trim("'")
  }
}

$ackDir = Join-Path $env:USERPROFILE '.nexestate\approvals'
New-Item -ItemType Directory -Force -Path $ackDir | Out-Null
$ackFile = Join-Path $ackDir '20261229161000.ack'
Set-Content -LiteralPath $ackFile -Encoding ascii -Value 'checksum-sha256=a0959ff822a5f6417c64104012b3decbcd879496d315e20b35a2e49ad0be5e14'

$env:NEXESTATE_PRODUCTION_SQL_OWNER_ACK_FILE = $ackFile
$env:NEXESTATE_PRODUCTION_SQL_APPROVAL = 'ynpdtbgmbunntckqmcaf:20261229161000:a0959ff822a5f6417c64104012b3decbcd879496d315e20b35a2e49ad0be5e14'
Remove-Item Env:CURSOR_AGENT,Env:CI,Env:GITHUB_ACTIONS,Env:NEXESTATE_ALLOW_AGENT_PRODUCTION_SQL -ErrorAction SilentlyContinue

$confirm = Read-Host 'Type YES to apply 20261229161000 to production'
if ($confirm -ne 'YES') { throw 'Cancelled' }
node .\scripts\production-apply-sql.mjs 20261229161000 $mig
Write-Host 'PASS production-apply-sql 20261229161000'
```

---

## 3) SQL Editor — אימות קריאה

```sql
-- PR #133 concurrency forward-fix verify (read-only, no PII)
SELECT
  EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261229161000'
  ) AS migration_61000_applied,
  EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261229160000'
  ) AS migration_60000_still_present,
  (
    SELECT count(*)::int FROM information_schema.parameters
    WHERE specific_schema = 'public'
      AND specific_name LIKE 'finalize_public_inquiry_email_slot%'
      AND parameter_name = 'p_claim_token'
  ) AS finalize_has_claim_token,
  has_function_privilege('anon', 'public.claim_public_inquiry_email_slot(uuid,text,boolean,int)', 'EXECUTE') AS anon_claim,
  has_function_privilege('service_role', 'public.claim_public_inquiry_email_slot(uuid,text,boolean,int)', 'EXECUTE') AS service_claim;

SELECT visitor_email_status, admin_email_status, count(*)::int AS n
FROM public.public_site_inquiries
GROUP BY 1, 2
ORDER BY 1 NULLS FIRST, 2 NULLS FIRST;
-- Expect: historical rows still NULL/NULL (unchanged by forward-fix).
```

**צפוי:** `migration_61000_applied=true` · `60000` עדיין true · `finalize_has_claim_token>=1` · `anon_claim=false` · `service_claim=true`.

---

## 4) Edge deploy (אחרי DB)

```powershell
#Requires -Version 5.1
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath 'C:\Users\User\NexEstate-v2'
# אל תשנו RESEND_* / PUBLIC_INQUIRY_NOTIFY_EMAIL
$confirm = Read-Host 'Type YES to deploy notify-public-inquiry'
if ($confirm -ne 'YES') { throw 'Cancelled' }
node .\scripts\invoke-supabase-deploy.mjs functions deploy notify-public-inquiry --remote=ynpdtbgmbunntckqmcaf --yes
Write-Host 'PASS Edge deploy'
```

---

## 5) מיזוג FE + בדיקת קבלה

```powershell
gh pr view 133 --json headRefOid,state
# לאחר אישור: gh pr merge 133 --merge --delete-branch=false
```

בדיקה: פנייה ציבורית **אחת** חדשה בלבד. Video Studio OFF. PR #118 לא נוגע.
