# Suggested PR split (local branch `feat/wave-b-d-public-dec14`)

| Package | Paths (indicative) | Prod DB? |
|---------|-------------------|----------|
| **1 — Production safeguards** | `scripts/production-apply-sql.mjs`, `scripts/lib/sql-target-guard.*`, `docs/PRODUCTION_SQL_SAFEGUARDS.md`, `docs/incidents/*`, `vite.config.ts` | No |
| **2 — Wave B+** | `supabase/migrations/20261229100000_*`, agency UI/services, `wave-b-plus*.spec.ts` | **Yes** (after owner incident decision) |
| **3 — Wave D** | `supabase/migrations/20261229101000_*`, marketing analytics UI, `wave-d*.spec.ts` | **Yes** (separate approval) |
| **4 — Public website** | `Landing*`, `PricesPage`, `OWNER_DECISION_REGISTER_PUBLIC_20261214.md` | No |

**PR #118:** branch `pr118-docs-resolve` (merged `main` locally) — push separately from feat branch.