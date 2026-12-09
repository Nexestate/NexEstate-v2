# PR #21 + #37 — integrated renewal → signing → vault E2E

**Status:** **blocked for prod** until `renew_lease_atomic` + finance copy share one approved migration path.

## Local combined flow (manual checklist)

| Step | Component | Local flag / SQL |
|------|-----------|------------------|
| 1 | Active lease | seed / Playwright |
| 2 | Renewal draft | `VITE_ENABLE_LEASE_RENEWAL=true` + **`VITE_ENABLE_LEASE_RENEWAL_ATOMIC=true`** for finance copy |
| 3 | Finance copy | `finance_copy_renewal_terms` (draft `33200`) |
| 4 | Agreement / signing link | existing broker UI |
| 5 | Sign + Hebrew PDF | Edge #51 (`functions serve`) |
| 6 | Vault document | #37 draft + tenant documents bucket |

**Current app guard:** `createRenewalLease` with finance ledger on is **blocked** without `VITE_ENABLE_LEASE_RENEWAL_ATOMIC=true` (see `docs/PR52_DEPLOY_APPROVAL_DEC2026.md`).

## E2E automation (local)

`node scripts/local-renewal-integrated-e2e.mjs` → **10/10 PASS** (2026-12-09) עם:

- מיגרציות finance עד `33300`
- Edge חתימה עברית (#51) טעון ב-`functions serve` יחיד

כולל: RPC אטומי, idempotency, העתקת ancillary, חתימה, יצירת שכ״ד ללא כפילות. כספת PDF — שלב נפרד (#37) בסקריפט עתידי.

## Owner GO

- [ ] Deploy #21 `renew_lease_atomic` (+ RLS) on staging
- [ ] Extend RPC or add wrapper to call `finance_copy_renewal_terms` in same transaction
- [ ] Then enable both finance ledger and renewal flags on staging only