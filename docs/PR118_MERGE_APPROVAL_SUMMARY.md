# PR #118 — documentation merge approval summary

**PR:** docs(checkpoint-a2): VAT summary and A2 verification  
**Status:** Open — **do not merge** without owner approval.

## Contents (safe)

- VAT readonly summary and JSON inventory (`vat-unknown-leases-20261213.json`) — **no PII in structured fields by design**; review before merge.
- A2 security/signing documentation, audit artifacts references.
- Helper scripts under `scripts/` (local regression / VAT summary generation).

## Not in PR

- **No** database migrations or lease updates.
- **No** bulk VAT classification or charge generation.

## Hebrew owner report

Branch `fix/regression-and-owner-qa` adds `docs/VAT_RECONCILIATION_OWNER_HE_20261214.md` — can be cherry-picked onto #118 or merged after #127 per owner preference.

## Deployment

Documentation-only PR — **no production deploy required** for doc merge; Vercel may still build if merged to main (evaluate Ignored Build Step with owner).

## Authorization

- Merge #118: **owner approval required**