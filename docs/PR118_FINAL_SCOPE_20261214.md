# PR #118 — curated scope vs `main` (`757cb85`)

Branch `pr118-docs-resolve` (local merge commit `8b2b867`) diverged from original #118 by merging `main`.

## Diff vs `main` (11 files)

| Area | Files | Notes |
|------|-------|-------|
| VAT docs | `docs/VAT_*`, `docs/data/README.md`, removed `vat-unknown-leases json` | No raw lease JSON in repo; summary only |
| A2 scripts | `scripts/generate-vat-unknown-summary.mjs`, `run-a2-localdb-regression.mjs` | Read-only VAT tooling |
| **Not docs-only** | `e2e-localdb/signing-wizard-mobile.spec.ts` | Mobile signing wizard audit (7-step alignment with `main`) |
| Misc | `.gitignore`, audit/plan markdown tweaks | |

**Duplicate VAT on main:** `docs/VAT_RECONCILIATION_OWNER_HE_20261214.md` already merged via #127 — do not re-add.

## Smallest practical package

Cherry-pick from `pr118-docs-resolve` onto fresh `main`:

- VAT summary + readonly doc + data README + generator script  
- **Exclude** `signing-wizard-mobile.spec.ts` unless owner wants that E2E in #118

## Vercel

Any merge to `main` triggers a production build. Docs-only branch from `main` without `src/` changes still builds if Vercel watches the repo (verify Ignored Build Step in dashboard — **not** changed by agent).

## Constraints honoured

29 leases unchanged; no classification/charges/DB/git rewrite.