# PR #21 — Lease renewal (atomic) deploy approval

**Baseline:** `prep/lease-renewal-rpc-migration` @ `9e5d65e` · **extended locally** with `20261209233300_renew_lease_finance_atomic.sql` on finance branch.

## Migrations (local order)

1. `20261207120000_lease_renewal_rpc_prep.sql` (base `renew_lease_atomic`)
2. `20261209233200_finance_renewal_and_meter_alloc.sql` (finance copy RPC)
3. **`20261209233300_renew_lease_finance_atomic.sql`** — **חובה** לשילוב finance

## Atomic behaviour

- `renew_lease_with_finance_atomic` — insert חוזה, סגירת קודם, `finance_copy_renewal_terms` בטרנזקציה אחת.
- `p_idempotency_key` — Retry מחזיר אותו `lease id`.
- **לא** מעתיק receipts/checks/historical charges.

## App flags

- `VITE_ENABLE_LEASE_RENEWAL=true`
- `VITE_ENABLE_LEASE_RENEWAL_ATOMIC=true` — נדרש עם `VITE_ENABLE_FINANCE_LEDGER=true`

## Local QA

```bash
node scripts/local-renewal-integrated-e2e.mjs
```

## NO-GO prod

Finance ledger + renewal בלי מיגרציה 33300.