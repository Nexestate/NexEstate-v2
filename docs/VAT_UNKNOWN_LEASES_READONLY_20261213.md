# VAT — leases with `monthly_rent_amount_basis = unknown` (read-only)

**Target:** `ynpdtbgmbunntckqmcaf` · **Date:** 2026-12-13 · **No rows modified.**

## Summary

| Metric | Value |
|--------|------:|
| Leases with basis `unknown` | **29** |
| Production charge generation from this report | **none** |
| Recommended bulk reclassification | **owner approval required** |

## Finding

All 29 rows use **18% VAT** on the lease record. Many pair a **lease `monthly_rent`** that looks like a net-back-computed amount (e.g. ₪1,355.93) with a **unit `monthly_rent`** that matches the owner’s rounded gross (e.g. ₪1,600). That pattern is consistent with historical imports that stored net-equivalent lease amounts without persisting an explicit gross/net basis flag.

**Examples (lease → unit rent):**

| lease `monthly_rent` | unit `monthly_rent` | implied |
|---------------------:|--------------------:|---------|
| 1,355.93 | 1,600 | 1600 ÷ 1.18 ≈ 1355.93 |
| 932.20 | 1,100 | 1100 ÷ 1.18 ≈ 932.20 |
| 889.83 | 3,150 | likely different era / rate (needs manual review) |

## Regression expectations (when corrected)

- ₪4,500 entered as **gross** stays ₪4,500 (see `vat-4500-e2e` local suite).
- ₪1,000 **net** at 18% → ₪1,180; at 17% → ₪1,170.
- **Exempt** and explicitly chosen basis must not be auto-overwritten.

## Next steps (blocked on approval)

1. Per-row classification proposal (gross vs net vs exempt) with financial impact totals.
2. Targeted migration script with counts — **not** a blanket `UPDATE`.
3. Re-run charge-generation tests in local synthetic QA only.

Human-readable table (no UUIDs): [`VAT_UNKNOWN_LEASES_SUMMARY_20261213.md`](./VAT_UNKNOWN_LEASES_SUMMARY_20261213.md).

Raw export stays local only: `docs/data/vat-unknown-leases-20261213.json` (gitignored).