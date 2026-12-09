# Wrapper for PowerShell — forwards to Node loader (no token in this script).
param(
  [Parameter(ValueFromRemainingArguments = $true)]
  [string[]]$Remaining
)

$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
if (-not $Remaining -or $Remaining.Count -eq 0) {
  Write-Error 'Usage: .\scripts\invoke-supabase-deploy.ps1 migration list --linked'
}
& node (Join-Path $here 'invoke-supabase-deploy.mjs') @Remaining
exit $LASTEXITCODE