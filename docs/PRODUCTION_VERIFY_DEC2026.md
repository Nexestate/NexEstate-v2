# אימות Production — דצמבר 2026

## #48 @ `1371a2a` (אחרון)

| שדה | ערך |
|-----|-----|
| **GitHub `main`** | `1371a2aabe3fa550ea48237dc9543599f4defe40` |
| **GitHub Deployment (Production)** | `2026-12-09T08:50:45Z` |
| **Deployment status** | `success` — SHA `1371a2a` |
| **Vercel environment** | Production |
| **Smoke (לא מחובר)** | `GET https://www.nexestate.co/login` → **200** (לא הורץ מחדש בסבב זה — אין redeploy מטרתי) |

## #47 @ `5684b90`

| שדה | ערך |
|-----|-----|
| **GitHub `main`** | `5684b909bf94f6d240f02d042b395cfaa5640d97` |
| **GitHub Deployment (Production)** | `8403830840` · `2026-12-09T08:28:56Z` |
| **Deployment status** | `success` — «Deployment has completed» |
| **Vercel environment** | Production |
| **Smoke (לא מחובר)** | `GET https://www.nexestate.co/login` → **200** |

### מגבלות אימות

- לא אומת SHA בבאנדל ה-JS בדפדפן (דורש בדיקה ידנית / `x-vercel-id`).
- לא בוצע smoke מחובר לדשבורד בשלב זה.
- Deployments API מציג `production_environment: false` ב-JSON הגולמי — הסטטוס הרלוונטי הוא `environment: Production` + `state: success`.

## ענפי המשך מול PR רשמי

| נושא | PR GitHub | ענף מתקדם | SHA טיפ |
|------|-----------|-----------|---------|
| חידוש חוזים | #21 `prep/lease-renewal-rpc-migration` | `prep/lease-renewal-ui-rpc` | `13c85d2` (UI→DB E2E) vs `894f5ac` (RPC migration בלבד) |
| שיווק | #28 Draft schema | `prep/marketing-local-integration` | `40503b6` — service + scripts |
| שיווק UI | #28 | `prep/marketing-listings-schema-draft` | `4d43078` |