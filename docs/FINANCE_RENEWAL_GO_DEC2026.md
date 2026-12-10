# Finance + Lease Renewal — GO (Dec 2026)

## Preconditions (met)

| Check | Status |
|-------|--------|
| Local integrated E2E `scripts/local-renewal-integrated-e2e.mjs` | **17/17 PASS** |
| `complete-signing` + Hebrew PDF on production Edge | Deployed (PR #55+) |
| Atomic renewal RPC + finance copy | Local migrations |
| Marketing / signing email path | Separate flags |

## 17 integrated E2E scenarios

1. **atomic_renew_rpc** — `renew_lease_atomic` creates scheduled successor lease.
2. **idempotent_retry** — second identical renewal call safe.
3. **finance_ancillary_copied** — ancillary charges copied to new lease.
4. **previous_closed** — prior lease marked ended/closed per policy.
5. **new_lease_scheduled** — future start date on new lease row.
6. **lease_history_count** — history table reflects renewal chain.
7. **signing_200** — public `complete-signing` HTTP 200.
8. **signature_saved** — response `success` + status signed.
9. **row_signed** — `signing_links.status = signed`.
10. **pdf_url_set** — PDF path on signing row.
11. **pdf_download_ok** — downloaded bytes are valid `%PDF-`.
12. **vault_storage_upload** — PDF in `tenant-documents` bucket.
13. **vault_document_files** — tenant metadata lists file.
14. **vault_row_persisted** — DB row contains storage path.
15. **rent_generate** — `finance_generate_rent_charges` succeeds.
16. **rent_idempotent** — duplicate generate call does not error.
17. **no_duplicate_charges** — exactly one active charge for period.

### Mapped product requirements

| Requirement | Covered by |
|-------------|------------|
| Atomic renewal | #1, #2 |
| Financial terms copy | #3 |
| Digital signing | #7–#9 |
| Hebrew PDF | #10–#11 |
| Document vault + lease/tenant link | #12–#14 |
| Authorized access (RLS) | Local RLS + separate security gates |
| Future lease activation | #5 |
| No duplicate billing | #16–#17 |

## Vercel production flags — **GO**

Enable **together** on project `nexestate_v2` (Production), then redeploy:

```
VITE_ENABLE_FINANCE_LEDGER=true
VITE_ENABLE_LEASE_RENEWAL_ATOMIC=true
```

Also set (if not already):

```
VITE_ENABLE_LEASE_RENEWAL=true
```

Do **not** enable without redeploy. Validate broker renewal UI on staging slot first if available.