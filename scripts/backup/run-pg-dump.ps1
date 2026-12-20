# NexEstate production logical backup via pg_dump (local only).
# Requires: supabase/.env.backup.local with NEXESTATE_DATABASE_URL=postgresql://...
# Does not print secrets.

$ErrorActionPreference = 'Stop'
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
Set-Location $root

$pgDump = Get-Command pg_dump -ErrorAction SilentlyContinue
if (-not $pgDump) {
  Write-Host '[backup] pg_dump not found. Install PostgreSQL client (e.g. winget install PostgreSQL.PostgreSQL) and retry.'
  node scripts/backup/check-pg-dump-env.mjs
  exit 1
}

node scripts/backup/check-pg-dump-env.mjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$envFile = Join-Path $root 'supabase\.env.backup.local'
$line = Get-Content $envFile | Where-Object { $_ -match '^\s*NEXESTATE_DATABASE_URL=' } | Select-Object -First 1
if (-not $line) {
  Write-Host '[backup] NEXESTATE_DATABASE_URL missing in supabase/.env.backup.local'
  exit 1
}
$uri = ($line -replace '^\s*NEXESTATE_DATABASE_URL=', '').Trim().Trim('"')

$dest = Join-Path $env:USERPROFILE "NexEstate-prod-backups\$(Get-Date -Format 'yyyy-MM-ddTHH-mm-ss')"
New-Item -ItemType Directory -Path $dest -Force | Out-Null

Write-Host "[backup] Writing to $dest"

Write-Host '[backup] Delegating to run-full-logical-backup.mjs (MANIFEST + SHA-256 + auth + storage meta)'
node scripts/backup/run-full-logical-backup.mjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$latest = Get-ChildItem (Join-Path $env:USERPROFILE 'NexEstate-prod-backups') | Sort-Object Name -Descending | Select-Object -First 1
if ($latest) {
  node scripts/backup/verify-backup-bundle.mjs $latest.Name
  exit $LASTEXITCODE
}