# Production credential isolation (owner procedure)

## Goals

- Local development and E2E **never** load production Supabase PAT.
- Production SQL apply is **owner-operated** at release time, not agent-automated.

## Implementation procedure (owner-approved architecture)

### Phase A — Dev machine used by Cursor / E2E

1. **Local `.env.local`** — only `VITE_SUPABASE_URL=http://127.0.0.1:54421` and local anon key.
2. **Remove or rename** any `supabase/.env.deploy.local` (or similar) with production PAT from folders opened by agents.
3. **Never** export `NEXESTATE_PRODUCTION_SQL_APPROVAL` in shell profiles used for daily dev.
4. Playwright / Docker bootstrap must use `assertLocalSupabaseTarget` paths only (see `sql-target-guard.mjs`).

### Phase B — Release workstation (owner only)

1. Store PAT in `%USERPROFILE%\.nexestate\deploy\supabase.env` (chmod/ACL: owner user only).
2. Open **new** PowerShell (not agent-linked); `Get-Content` PAT into session only:
   ```powershell
   $env:SUPABASE_ACCESS_TOKEN = (Get-Content "$env:USERPROFILE\.nexestate\deploy\supabase.env" -Raw).Trim()
   ```
3. Create ack file: `%USERPROFILE%\.nexestate\approvals\20261229110000.ack` with single line `checksum-sha256=2438ad80819ded4237a2cca1b505d0a994044d44279cd47a7814e740195a0638`
4. Set `NEXESTATE_PRODUCTION_SQL_OWNER_ACK_FILE` and `NEXESTATE_PRODUCTION_SQL_APPROVAL` (token from rollback package).
5. Run `node scripts/production-apply-sql.mjs …`; close shell.

### Phase C — CI / GitHub Actions

- No production PAT in repository secrets for migration apply (unless future gated workflow with manual approval — not enabled today).
- `NEXESTATE_ALLOW_AGENT_PRODUCTION_SQL` must remain **unset**.

## Residual bypass risks

| Path | Mitigation |
|------|------------|
| `supabase db push/query --linked` with PAT in profile | PAT not on agent machines |
| Supabase Dashboard SQL editor | IAM on org; separate from repo guards |
| MCP `execute_sql` on production project | Do not attach production MCP to agent sessions during freeze |

## Recommended layout

| Credential | Location | Used by |
|------------|----------|---------|
| Local anon/service | `.env.local` → `127.0.0.1:54421` | `npm run dev`, Playwright localDB |
| Production deploy PAT | **Not** in repo. Optional: `%USERPROFILE%\.nexestate\deploy\supabase.env` (owner machine only) | Owner runs `production-apply-sql.mjs` manually |
| Owner SQL ack | `%USERPROFILE%\.nexestate\approvals\<version>.ack` | Same session as apply |

## Owner apply checklist (production)

1. Confirm target `ynpdtbgmbunntckqmcaf` and migration version + SHA-256 printed by script.
2. Create ack file containing exactly: `checksum-sha256=<sha256 from script>`
3. Set (PowerShell example):
   - `$env:NEXESTATE_PRODUCTION_SQL_OWNER_ACK_FILE = "$env:USERPROFILE\.nexestate\approvals\20261229110000.ack"`
   - `$env:NEXESTATE_PRODUCTION_SQL_APPROVAL = "ynpdtbgmbunntckqmcaf:20261229110000:<sha256>"`
4. Run from repo: `node scripts/production-apply-sql.mjs 20261229110000 supabase/migrations-held/20261229110000_wave_b_plus_production_rollback.sql`
5. Verify with read-only queries (no further writes).

## Agent / Cursor rules

- Remove `supabase/.env.deploy.local` from agent environment or rename when doing local E2E.
- `NEXESTATE_PRODUCTION_SQL_APPROVAL` set by an agent **does not** satisfy policy without owner ack file; agents are blocked when `CI` / `CURSOR_AGENT` / `GITHUB_ACTIONS` unless `NEXESTATE_ALLOW_AGENT_PRODUCTION_SQL=1` (should remain unset).

## Residual bypass

- `npx supabase db query --remote=ynpdtbgmbunntckqmcaf` if PAT is in user profile.
- Mitigation: separate Windows/macOS user or vault; do not store PAT on dev machines used by agents.