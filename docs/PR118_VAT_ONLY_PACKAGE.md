# PR #118 — VAT-only package (preferred scope)

## Useful delta vs `main` (keep)

| File | Purpose |
|------|---------|
| `docs/VAT_UNKNOWN_LEASES_SUMMARY_20261213.md` | Aggregate summary **without** raw lease JSON |
| `docs/VAT_UNKNOWN_LEASES_READONLY_20261213.md` | Minor alignment (if not duplicate) |
| `docs/data/README.md` | Documents readonly VAT workflow |
| `scripts/generate-vat-unknown-summary.mjs` | Regenerate summary from local guarded data |
| `scripts/run-a2-localdb-regression.mjs` | Local regression runner |
| `.gitignore` | Ignore sensitive VAT JSON paths |

## Exclude

| File | Reason |
|------|--------|
| `e2e-localdb/signing-wizard-mobile.spec.ts` | Test code; main has newer wizard tests |
| `docs/data/vat-unknown-leases-20261213.json` | **Removed** on branch — good |
| `docs/VAT_RECONCILIATION_OWNER_HE_20261214.md` | Already on `main` via #127 |

## Local preparation

```bash
git checkout main
git checkout -b pr118-vat-only-local
git checkout pr118-docs-resolve -- docs/VAT_UNKNOWN_LEASES_SUMMARY_20261213.md docs/data/README.md scripts/generate-vat-unknown-summary.mjs scripts/run-a2-localdb-regression.mjs
# cherry-pick doc tweaks only if diff is non-empty vs main
```

## If nothing remains after cherry-pick

Recommend **closing PR #118** — avoids Vercel build for duplicate docs.

**Not pushed / not merged** without owner approval.

## Recommendation (2026-12-14)

**Retain** VAT summary + `generate-vat-unknown-summary.mjs` + `run-a2-localdb-regression.mjs` + `docs/data/README.md` if summary is not already on `main`.  
**Close** PR #118 if cherry-pick yields only duplicate markdown after #127 — avoids needless Vercel build.