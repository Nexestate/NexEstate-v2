# PowerShell 5.1 — אימות + ack למיגרציית מייל פניות (לפני apply)

**Target:** `ynpdtbgmbunntckqmcaf` · **אין** apply / Edge deploy בלי אישור נוסף.

```powershell
Set-Location C:\Users\User\NexEstate-v2
git fetch origin
git checkout fix/comms-inquiry-admin-uat
git pull

$mig = Join-Path $PWD 'supabase\migrations\20261229160000_public_inquiry_email_delivery.sql'
$edge = Join-Path $PWD 'supabase\functions\notify-public-inquiry\index.ts'
$migHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $mig).Hash.ToLowerInvariant()
$edgeHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $edge).Hash.ToLowerInvariant()

if ($migHash -ne 'eb5a76fa7f3910158f6ddf80e1d1dd7dd47ff835c07d9af947d9b525b9832398') {
  throw "Migration checksum mismatch: $migHash"
}
if ($edgeHash -ne '65ac1c55707d439c0f011253fbce1edfbe1551d4a0e3ff5819002b8add797acc') {
  throw "Edge checksum mismatch: $edgeHash"
}
Write-Host 'PASS migration + Edge checksums (lowercase)'

# Ack מחוץ לריפו — הבעלים בלבד יוצרים את הקובץ
$ackDir = Join-Path $env:USERPROFILE 'nexestate-owner-acks'
New-Item -ItemType Directory -Force -Path $ackDir | Out-Null
$ackFile = Join-Path $ackDir '20261229160000.ack'
Set-Content -LiteralPath $ackFile -Encoding ascii -Value 'checksum-sha256=eb5a76fa7f3910158f6ddf80e1d1dd7dd47ff835c07d9af947d9b525b9832398'
Write-Host "Ack written: $ackFile"

# Approval token (רק כשמאשרים apply):
# $env:NEXESTATE_PRODUCTION_SQL_APPROVAL = 'ynpdtbgmbunntckqmcaf:20261229160000:eb5a76fa7f3910158f6ddf80e1d1dd7dd47ff835c07d9af947d9b525b9832398'
# $env:NEXESTATE_PRODUCTION_SQL_OWNER_ACK_FILE = $ackFile
```

## Secret חסר (ידני)

```powershell
# אל תדביקו ערכים בצ׳אט. הגדירו ב-Dashboard או:
# npx supabase secrets set PUBLIC_INQUIRY_NOTIFY_EMAIL=you@example.com --remote=ynpdtbgmbunntckqmcaf
```

קיימים כבר: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `APP_URL`.
