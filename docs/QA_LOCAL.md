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

## מה לא נכלל

- נתוני פרודקשן אמיתיים
- כתיבה ל־DB
- מע"מ מול נתונים אמיתיים (ניתן להרחיב בדיקות Vitest קיימות)

## צילומי מסך

Playwright שומר `screenshot: only-on-failure` בתיקיית `test-results/`.