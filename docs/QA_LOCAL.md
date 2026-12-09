# QA מקומית (Demo) — NexEstate

## מטרה

בדיקות אוטומטיות **ללא** Supabase בפרודקשן ו**ללא** פרטי התחברות של בעל המערכת.

## מצב Demo

`npm run build:qa` מגדיר `VITE_QA_DEMO=true` — מכריח demo mode **רק בארטיפקט QA המקומי** (לא בפריסת Vercel הרגילה).

## Playwright

```bash
npm install
npx playwright install chromium
npm run test:e2e
```

`playwright.config.ts` מריץ `npm run build:qa` (בנייה ללא Supabase) ואז `vite preview` על פורט 4173.

## מה נבדק

- התחברות דמו (localStorage `nexestate-demo-user`)
- טעינת מסכים גלובליים (נכסים, יחידות, שוכרים, חוזים, תשלומים)
- ניווט נכס — subnav יחיד ולשוניות יחידות/חוזים
- החלפת מצב כהה/בהיר (כפתור בכותרת)
- צילום בסיס לדשבורד (`broker-home.png` בפלט הבדיקה)
- פרויקטים: `desktop` (1280), `desktop-1024`, `tablet-768`, `mobile-430`, `mobile-390`, `mobile-360`
- `e2e/property-centric-qa.spec.ts` — redirects, שיווק, עץ נכס, הסכמים, דוחות, KPI
- `e2e/kpi-and-filters.spec.ts` — לידים פעילים, תחזוקה prop-3, חזרה בדפדפן, דוחות ב-URL
- `e2e/responsive-shell.spec.ts` — RTL, theme, subnav, שני נכסים מנוהלים בסיידבר
- **144** בדיקות סה״כ (24×6 פרויקטים, PR #31) · Vitest **76**
- צילומים: `screenshot: on` · כשלונות ב-`test-results/`

## Supabase Local (אינטגרציה אמיתית)

דרוש: `supabase start` (nexestate-v2), Docker.

| סקריפט | PR / נושא | הערות |
|--------|-----------|--------|
| `node scripts/local-public-marketing-rls-v49.mjs` | #49 | החלת `20261209130000_public_properties_featured_rls.sql` מקומית לפני הרצה |
| `node scripts/local-stack-integration.mjs` | #34–#37 | Auth, notify-share, signing RPC, storage |

תוצאה אחרונה #49 (מקומי, 2026-12-09): כל הבדיקות `PASS`.

## מה לא נכלל

- נתוני פרודקשן אמיתיים
- כתיבה ל־DB בפרוד
- מע"מ מול נתונים אמיתיים (ניתן להרחיב בדיקות Vitest קיימות)

## צילומי מסך

Playwright שומר `screenshot: only-on-failure` בתיקיית `test-results/`.