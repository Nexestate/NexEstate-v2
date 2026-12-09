# מוכנות מודולים באתר החי (דגלים Vercel)

## פריסה אוטומטית

שינוי **Environment Variables בלבד** לא מזריק ערכים ל-bundle — נדרש **Redeploy** ל-Production.

אחרי merge `main` עם חיווט דגלים (`productCapabilities.ts`), Production מתעדכן ב-GitHub Deployments.

## דגלים (מצבך הנוכחי)

| דגל | Production | התנהגות UI |
|-----|------------|------------|
| `VITE_ENABLE_MARKETING_LISTING_DRAFT` | TRUE | טיוטת שיווק יחידות (`canDraftUnitListing`) |
| `VITE_ENABLE_TENANT_CARD_SHARE` | TRUE | שיתוף כרטיס RPC (`create_tenant_card_share`) |
| `VITE_ENABLE_TENANT_MESSAGING` | TRUE | הודעות `in_app` בלבד — **לא** דוא״ל |
| `VITE_ENABLE_TENANT_DOCUMENTS` | TRUE | כספת מסמכים + bucket `tenant-documents` |
| `VITE_ENABLE_FINANCE_LEDGER` | FALSE | לוח כספים מוסתר |
| `VITE_ENABLE_LEASE_RENEWAL_ATOMIC` | FALSE | חידוש+פיננסי חסום |

## בדיקות לפני GO

```bash
node scripts/module-release-gate.mjs
node scripts/production-smoke.mjs
npm test && npm run build
```

Edge: `TENANT_MESSAGING_PROVIDER` לא מוגדר בפרוד → שליחת אימייל **503** (מכוון).

## פיננסים + חידוש (לאחר מכן)

הפעילו **יחד** רק אחרי:

- `node scripts/local-renewal-integrated-e2e.mjs` PASS
- PDF חתום בכספת (מקומי)
- אז `VITE_ENABLE_FINANCE_LEDGER=true` + `VITE_ENABLE_LEASE_RENEWAL_ATOMIC=true` + Redeploy