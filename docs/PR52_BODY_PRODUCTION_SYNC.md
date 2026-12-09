## Production sync (Dec 2026)

This PR includes **Git parity** with Supabase prod `ynpdtbgmbunntckqmcaf`:

- All applied SQL migrations (waves #49–#37, #28, #50, #36, finance #52, atomic #21)
- `send-tenant-messages` Edge source
- Marketing RLS uses `shared_with`
- `20261207120500` lease RPC prep split — `docs/MIGRATION_HISTORY_RECONCILIATION_DEC2026.md`
- Deploy CLI, smoke, backup checksum scripts
- `docs/PRODUCTION_ACTIVATION_REPORT_DEC2026.md`

### Do NOT re-run migrations on production

Already applied; this PR is for `main`, local reset, and Vercel builds.

### After merge

1. Vercel: `docs/VERCEL_NEXESTATE_LINK_DEC2026.md`
2. Flags: `docs/FEATURE_FLAGS_ROLLOUT_DEC2026.md`
3. `node scripts/production-smoke.mjs`

### Test plan

- [ ] Vercel preview build
- [ ] Local clean DB migration order
- [ ] Production smoke (read-only)
- [ ] Finance E2E local before finance flags