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
- פרויקט `tablet` (iPad) ו-`mobile-chrome` (Pixel 5)
- `e2e/property-centric-qa.spec.ts` — redirects, שיווק מפורש, עץ נכס בסיידבר, הסכמים לחתימה, דוחות `?property=`, KPI `unitStatus`, לשוניות נכס, צילומים
- **17** בדיקות Chromium (דצמבר 2026, PR #30 — כולל KPI חוזים וניווט נכסים)

## מה לא נכלל

- נתוני פרודקשן אמיתיים
- כתיבה ל־DB
- מע"מ מול נתונים אמיתיים (ניתן להרחיב בדיקות Vitest קיימות)

## צילומי מסך

Playwright שומר `screenshot: only-on-failure` בתיקיית `test-results/`.