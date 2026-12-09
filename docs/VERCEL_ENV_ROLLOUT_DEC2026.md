# Vercel Environment Variables — NexEstate (`nexestate_v2`)

Project: [nexestate_v2](https://vercel.com/nexus-d804/nexestate_v2) (team **nexus-d804** — Git integration פעיל ל-PR #52).

## בסיס (חובה — Production + Preview)

| Variable | Value source | Module | Env | Dependencies |
|----------|----------------|--------|-----|--------------|
| `VITE_SUPABASE_URL` | `https://ynpdtbgmbunntckqmcaf.supabase.co` | All | Production, Preview | — |
| `VITE_SUPABASE_ANON_KEY` | Dashboard → API → anon/publishable | All | Production, Preview | — |
| `VITE_APP_URL` | `https://www.nexestate.co` | Auth redirects | Production | — |

## הפעלה הדרגתית (סדר)

| Order | Variable | Value | Module | Notes |
|------:|----------|-------|--------|-------|
| 1 | `VITE_ENABLE_MARKETING_LISTING_DRAFT` | `true` | שיווק יחידות | אחרי DB #28+#49 |
| 2 | `VITE_ENABLE_TENANT_CARD_SHARE` | `true` | שיתוף כרטיס שוכר | DB #50 |
| 3 | `VITE_ENABLE_TENANT_MESSAGING` | `true` | הודעות | Edge `send-tenant-messages`; **לא** מציג אימייל עד Resend |
| 4 | — | — | חתימות | RPC #36 + Edge #51 (לרוב ללא flag) |
| 5 | `VITE_ENABLE_TENANT_DOCUMENTS` | `true` | כספת | #37 |
| 6 | `VITE_ENABLE_FINANCE_LEDGER` | `true` | פיננסי | #52; **לא** עם renewal בלי atomic |
| 7 | `VITE_ENABLE_LEASE_RENEWAL_ATOMIC` | `true` | חידוש אטומי | **יחד** עם #6 רק אחרי E2E vault+PDF |

## כבוי / אסור ב-QA

| Variable | Reason |
|----------|--------|
| `VITE_ENABLE_LEASE_RENEWAL` (legacy) | השתמש ב-`…_ATOMIC` בלבד |
| Resend / payment provider secrets | **לא** ב-Vite — Edge/Supabase secrets only |

אחרי כל שינוי: **Redeploy** Production.