# VAT historical leases — reconciliation proposal (approval required)

**Target:** `ynpdtbgmbunntckqmcaf` · **No automated changes.**

## Scope

- **29** leases with `monthly_rent_amount_basis = unknown` (unchanged in DB).
- Read-only inventory: [`data/vat-unknown-leases-20261213.json`](./data/vat-unknown-leases-20261213.json).

## Classification buckets (per-row proposal only)

| Bucket | Meaning | Action after approval |
|--------|---------|------------------------|
| **Gross-like** | Unit rounded rent matches lease × 1.18 | Set basis `gross`; lease amount unchanged |
| **Net-like** | Lease ≈ unit ÷ 1.18 | Set basis `net`; lease amount unchanged |
| **Exempt** | VAT-exempt contract | Keep exempt; no rate change |
| **Inactive** | Ended / superseded lease | No charge generation |
| **Ambiguous** | Mismatch both patterns | Manual review row-by-row |

## Explicit non-actions

- No bulk `UPDATE` without signed-off migration.
- No rent charge generation in production.
- No Git history rewrite.

## Owner decision

Approve (1) bucket counts per row, (2) targeted migration PR, (3) local-only charge regression before any prod financial write.