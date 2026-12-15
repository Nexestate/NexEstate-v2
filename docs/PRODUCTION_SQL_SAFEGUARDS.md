# Production SQL safeguards (2026-12-14)

## Policy

- **Local** bootstrap/E2E: **127.0.0.1 / localhost** only.
- **Production** SQL: requires owner-issued `NEXESTATE_PRODUCTION_SQL_APPROVAL` matching `ref:version:sha256(file)`.
- `SUPABASE_YES` alone **does not** authorize production writes.

## `production-apply-sql.mjs`

Requires **both**:

1. `NEXESTATE_PRODUCTION_SQL_OWNER_ACK_FILE` — path to owner-written file containing `checksum-sha256=<hex>`
2. `NEXESTATE_PRODUCTION_SQL_APPROVAL` — `ynpdtbgmbunntckqmcaf:<version>:<same-sha256>`

Agents with `CI` / `GITHUB_ACTIONS` / `CURSOR_AGENT` are blocked even if env vars are set (unless `NEXESTATE_ALLOW_AGENT_PRODUCTION_SQL=1`, which should stay unset).

See [`OWNER_PRODUCTION_CREDENTIAL_ISOLATION.md`](OWNER_PRODUCTION_CREDENTIAL_ISOLATION.md).

SHA-256: `node -e "const c=require('crypto'),f=require('fs');console.log(c.createHash('sha256').update(f.readFileSync(process.argv[1])).digest('hex'))" path/to.sql`

## Agent / dev hygiene

- Do **not** keep `supabase/.env.deploy.local` loaded in shells used for local E2E.
- Never run `production-apply-sql.mjs` to fix local DB — use `node scripts/local-db-full-bootstrap.mjs`.

## Tests

`npx vitest run scripts/lib/sql-target-guard.test.mjs`

## Residual risk

Direct `npx supabase db query --remote=ynpdtbgmbunntckqmcaf` bypasses this repo guard if PAT is present.