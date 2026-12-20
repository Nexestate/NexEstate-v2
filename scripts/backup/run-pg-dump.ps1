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

& pg_dump $uri --schema=public --schema=auth --schema=storage --no-owner --no-privileges `
  -f (Join-Path $dest 'schema-public-auth-storage.sql')

& pg_dump $uri --schema=public --data-only --no-owner --no-privileges `
  --exclude-table=auth.schema_migrations `
  -f (Join-Path $dest 'data-public.sql')

$schemaFile = Join-Path $dest 'schema-public-auth-storage.sql'
$dataFile = Join-Path $dest 'data-public.sql'
if ((Get-Item $schemaFile).Length -lt 1024) {
  Write-Host '[backup] WARN: schema file suspiciously small — verify connection and permissions.'
  exit 1
}

@"
backup_at=$(Get-Date -Format 'o')
project_ref=ynpdtbgmbunntckqmcaf
schema_bytes=$((Get-Item $schemaFile).Length)
data_bytes=$((Get-Item $dataFile).Length)
"@ | Set-Content (Join-Path $dest 'manifest-local.txt')

Write-Host '[backup] OK — verify restore on isolated Supabase project or local Postgres only.'