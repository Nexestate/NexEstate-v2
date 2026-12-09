# מוכנות מודולים באתר החי (דגלים Vercel)

## פריסה אוטומטית

שינוי **Environment Variables בלבד** לא מזריק ערכים ל-bundle — נדרש **Redeploy** ל-Production.

**2026-12-09:** לאחר הגדרת ששת הדגלים ב-Vercel Production, push ל-`main` (`ae2f143`) הפעיל פריסה אוטומטית מוצלחת (GitHub Deployment #8414073316, Vercel `success`). **אין צורך ב-Redeploy ידני נוסף** אם הדגלים הוגדרו לפני הבילד הזה.

דומיין חי: [https://www.nexestate.co](https://www.nexestate.co) · בסיס קודם: `ae2f143` · אימות חי: `node scripts/live-module-verification.mjs`.

REST: `release-gate-security.mjs` משתמש ב-JWT anon דרך `resolve-prod-anon-jwt.mjs` (ללא הדפסת מפתחות).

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
node scripts/release-gate-security.mjs
npm test && npm run build
```

**תוצאות (2026-12-09):**

| בדיקה | סטטוס |
|--------|--------|
| `module-release-gate.mjs` | PASS — Edge messaging 401, bucket `tenant-documents` פרטי, טבלאות marketing/messaging/card |
| `production-smoke.mjs` | PASS — Edge functions, migrations, role guard |
| `release-gate-security.mjs` | PASS — RLS+מדיניות; REST behavioral עם JWT anon (CLI, לא ב-Git) |
| `local-renewal-integrated-e2e.mjs` | **17/17 PASS** — חידוש, פיננסים, חתימה, PDF עברית, כספת, חיובים |
| `npm test` | 124 PASS |
| אימייל ב-UI | `isTenantOutboundEmailUiEnabled()` תמיד **false** בפרוד; אין אופציית `email_mock` מחוץ לדמו |
| Edge `send-tenant-messages` | ללא `TENANT_MESSAGING_PROVIDER` → לא שולח דוא״ל |

**אחסון:** מטא־דאטה ו-RLS על `tenant-documents` אומתו; גיבוי **אובייקטים** ב-SQL dump לא כלול — ייצוא ידני מ-Dashboard לפי `storage-note.txt` בגיבוי.

**רגרסיה ארבעה מודולים (קוד + אינפרה):** חיווט דגלים ב-`productCapabilities.ts`, RPC `in_app` / `create_tenant_card_share`, כספת מאחורי `VITE_ENABLE_TENANT_DOCUMENTS`, טיוטת שיווק via `canDraftUnitListing`.

Edge: `TENANT_MESSAGING_PROVIDER` לא מוגדר בפרוד → שליחת אימייל **503** (מכוון).

## פיננסים + חידוש (לאחר מכן)

דגלים ב-Vercel: **FALSE** — UI לוח כספים וחידוש אטומי מושבתים (`leaseRenewalWrite.ts` חוסם שילוב פיננסים+חידוש ללא `VITE_ENABLE_LEASE_RENEWAL_ATOMIC`).

**GO לפרוד (לאחר merge PR חתימות עברית + אימות חי):**

1. פריסת Edge `complete-signing` (ו-`generate-agreement-pdf` אם משותף) ל-`ynpdtbgmbunntckqmcaf`
2. `node scripts/live-module-verification.mjs` PASS
3. Vercel Production Redeploy אם נדרש bundle חדש
4. הפעלה **יחד**: `VITE_ENABLE_FINANCE_LEDGER=true` + `VITE_ENABLE_LEASE_RENEWAL_ATOMIC=true`

שורש תקלת 500 היה WinAnsi/Helvetica על טקסט עברי ב-PDF — תוקן עם Noto Sans Hebrew + `@pdf-lib/fontkit`.