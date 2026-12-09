# Production deploy log — NexEstate (`ynpdtbgmbunntckqmcaf`)

**Site:** https://www.nexestate.co · **Vercel:** `nexestate_v2` (CLI team link still pending)

## CLI access (2026-12-09)

| Check | Result |
|-------|--------|
| Deploy env file | `supabase/.env.deploy.local` (gitignored) via `scripts/invoke-supabase-deploy.mjs` |
| `verify-supabase-deploy-access.mjs` | **PASS** — `functions list --remote=ynpdtbgmbunntckqmcaf` |
| MCP | **Not used** for deploy |

## Backup

| Run | Path | Status |
|-----|------|--------|
| Pre-migrations | `%USERPROFILE%\NexEstate-prod-backups\2026-12-09T14-58-47` | Schema/data OK; migration metadata via list |
| Post-waves | `%USERPROFILE%\NexEstate-prod-backups\2026-12-09T15-03-49` | **PASS** `verify-backup-artifacts.mjs` |

Storage objects: manual export per `storage-note.txt` in backup folder.

## Waves applied (owner approval)

| # | Module | DB | Edge | Notes |
|---|--------|----|------|-------|
| #49 | Public marketing RLS | `20261209130000` | — | Applied |
| #34 | Role guard | `20261208150000` | — | Applied |
| #35 | notify-share | `20261205160000` | `notify-share` v3 | Applied |
| #28 | Marketing listings | `20261207120000`, `08120000`, `09170000` | — | RLS uses `shared_with` |
| #50 | Tenant messaging | `20261209180000`, `09190000` | `send-tenant-messages` | Applied |
| #36 | Signing RPC | `20261208160000` | — | Applied |
| #51 | PDF/signing | — | `complete-signing`, `generate-agreement-pdf` | Applied |
| #37 | Document vault | `20261017130000` | — | Applied |
| #52 | Finance ledger | `20261209160000` → `09233300` (drafts promoted) | — | Applied |
| #21 | Renew atomic | `20261209233300` (+ prep SQL executed) | — | Applied |

Also: `20261010120000` support/import (idempotent).

**Note:** `20261207120000_lease_renewal_rpc_prep.sql` SQL was executed on prod; history tracks `20261207120000` from marketing migration file — reconcile in a follow-up migration rename if needed.

## Feature flags (Vercel prod)

`VITE_ENABLE_FINANCE_LEDGER`, `VITE_ENABLE_LEASE_RENEWAL_ATOMIC`, marketing/messaging flags remain **off** until explicit UX smoke + owner toggle.

## Smoke / follow-up

- [ ] Vercel: link `nexestate_v2` under NexEstate team (CLI still on `adwrks`)
- [ ] Signing Hebrew test link on prod (no mass email)
- [ ] `notify-share` unauthenticated → 401
- [ ] Finance UI: enable flags on staging first

## Preflight SQL

Run via: `node scripts/invoke-supabase-deploy.mjs db query --remote=ynpdtbgmbunntckqmcaf --read-only -f scripts/production-dashboard-preflight.sql`