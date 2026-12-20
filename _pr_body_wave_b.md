## Summary
- Improve local HE/EN lease extraction, field provenance, manual correction, durable queue, isolated apply/restore, and same-origin OCR assets.
- Harden tenant portal identity to verified auth session + server RPC, with held account-link SQL.
- Add backup planning/manifest/encryption scripts (no Storage copy), MFA enrollment UI, invoice local extract + human approve, occupancy/cashflow forecasts, and permission-scoped assistant.
- Keep Production lease writes, C1/C2 Edge/webhook/email, and held SQL unapplied.

## Test plan
- [x] `npx tsc -b`
- [x] Targeted and full vitest (340 tests; pre-existing platform-notification-emit `process.exit` warning)
- [x] QA demo browser: lease import queue/isolated apply/refresh, invoices, assistant, reports forecasts, MFA panel, vendors, tenant isolation, RTL, light/dark, mobile more-nav
- [ ] Production owner E2E after merge (no lease writes)
