# Feature flags — הפעלה הדרגתית (אחרי merge + Vercel)

**אין** להפעיל `VITE_ENABLE_FINANCE_LEDGER` + `VITE_ENABLE_LEASE_RENEWAL` בלי `VITE_ENABLE_LEASE_RENEWAL_ATOMIC`.

| שלב | Flag | תלות |
|-----|------|------|
| 1 | `VITE_ENABLE_PUBLIC_MARKETING` | DB #28+#49 |
| 2 | `VITE_ENABLE_TENANT_MESSAGING` | DB #50 + Edge `send-tenant-messages` |
| 3 | Signing (ללא flag / קיים) | Edge #51 + RPC #36 |
| 4 | `VITE_ENABLE_TENANT_DOCUMENTS` | #37 |
| 5 | `VITE_ENABLE_FINANCE_LEDGER` | #52 |
| 6 | `VITE_ENABLE_LEASE_RENEWAL_ATOMIC` | #21 + E2E vault PDF |

**כבוי בפרוד עד smoke:** Resend email, סליקה, iCount/GROW אמיתי.

הפעלה: Vercel → Environment Variables → Production → Redeploy.