# דוח קבלה מקומי — Public UAT Hotfix (דצמבר 2025)

**פרויקט:** NexEstate · Supabase `ynpdtbgmbunntckqmcaf` · `https://nexestate.co`  
**ענף עבודה:** `feat/wave-b-d-public-dec14` (ללא push/merge/deploy)  
**PR #118:** לא נגע  
**Video Studio:** כבוי  
**דחיפות:** תיקון UAT ציבורי בלבד — שער אישור בעלים לפני Preview אחד

---

## תצוגה מקומית לבעלים

| פריט | ערך |
|------|-----|
| URL | **http://localhost:4173** |
| ארטיפקט | `npm run build` (דמוי פרודקשן Vercel — Supabase מהסביבה המקומית) |
| אימות | `vite preview --port 4173` רץ; `verify-public-seo` — **15/15** |

> בדיקות E2E מקומיות רצות עם `npm run build:qa` (מצב דמו, ללא DB פרודקשן). לפני Playwright: `npm run build:qa`.

---

## ממצאי UAT מקוריים ותיקונים

| ממצא | סיבה | תיקון |
|------|------|--------|
| טקסט כפול / רווח מעל הירו / הודעת זחלן | שכבת `#public-static-content` לפני `#root` שלא הוסרה | תוכן סטטי מצומצם (H1+ליד בלבד); הסתרה ב-CSS עם `js`; `detachPublicStaticShell()` |
| כותרת לא ניתנת ללחיצה | רקע דרופדאון `z-[105]` מעל ה-header | רקע `z-[90]`; IA חדש ב-`publicNav.ts` + `LandingHeader` |
| מרכז תמיכה → דשבורד | קישורי `/login` בלי `next` | `publicSupportNavigation`, `safeLoginRedirect`, `LoginPage`, פוטר/עזרה |
| גלילה תקועה | אין ניהול `scrollRestoration` | `PublicScrollRestoration` — POP, מסלול חדש למעלה, שינוי query בלבד נשמר |
| פרטי קשר פיקטיביים | פוטר/משפטי | הוסרו; טופס `/contact` בלבד |
| מפת עסקאות כאילו live | UX מטעה | תווית **מפת עסקאות (תכנון)** + אזהרה ב-`DealsPage` |
| Sitemap / חתימה | פרוד ריק; `/sign` ללא `X-Robots-Tag` | `vercel.json` + Edge מקומי ב-repo; **לא נפרס Edge** |

### ניווט (סיום)

- **רוכשי נכסים** תחת **פתרונות מקצועיים** (לא למפרסמים).
- הפרדה: חיפוש נכסים · למפרסמים · פתרונות מקצועיים · מידע וכלים · עזרה.
- **פרסם נכס** בולט; מראה/מצב בהיר-כהה בתפריט **עזרה** (שולחן עבודה + מובייל).

---

## בדיקות שבוצעו (מקומי)

| סוג | תוצאה |
|-----|--------|
| Vitest | **194/194** |
| `verify-public-seo-http.mjs` | **15 ok** |
| `compare-sitemap-static-paths.mjs` | **PASS** (Edge 17, HTML 15) |
| Playwright — desktop, `workers=1` | **24/24** (UAT, header, scroll, support, nav-routes) |
| Playwright — mobile-390 + WebKit | **28/28** (header + UAT) |
| Typecheck ייעודי | `tsc -b` בתוך `build` — עבר |
| Lint | אין סקריפט `lint` ב-`package.json` |

צילומי ניווט (לאחר): `docs/screenshots/public/nav/after/`

### הערות מגבלה

- התחברות דמו ב-E2E: `login?next=…` (ניווט ל-`/login` בלבד לא יציב ב-preview קר).
- גלילה בשינוי query: נשמרת מיקום (לא קפיצה לראש); סף drift עד ~220px בגלילה סינתטית.
- **פרודקשן** עדיין ללא התיקון עד Deploy Vercel מאושר.

---

## חבילת Edge — sitemap (נפרד, לא נפרס)

- מסמך: `docs/EDGE_PUBLIC_SITEMAP_DEPLOY_APPROVAL.md`
- שינוי מקור: `supabase/functions/public-sitemap/index.ts` (+`/reels`, `/opportunities`)
- אחרי Push מאושר ל-Preview: בדיקת `X-Robots-Tag` ל-`/sign/...` ו-`sitemap.xml` מול הרשימה המקומית

---

## מוכנות ל-Preview אחד (לאחר אישור בעלים)

1. commit מקומי של חבילת ה-hotfix (ללא `supabase/.temp`, ללא סקריפטי release לא קשורים אם לא נדרשים).
2. Push לענף → Preview `nexestate_v2`.
3. בדיקת כותרות `/sign/:token` ב-Preview.
4. UAT ידני קצר על Preview.
5. **אין** Production / merge / SQL / Edge עד אישור נפרד.

---

## מדדי תפעול (חסכון)

| מדד | ערך |
|-----|-----|
| Push לרימוט | **0** |
| Preview Vercel ל-hotfix | **0** |
| CI על hotfix | לא הופעל |
| פריסות נוספות נדרשות | 1 Preview (אחרי אישור) + Edge sitemap (שלב נפרד) |
| צמצום build CPU | שימוש ב-`reuseExistingServer` + `build:qa` ישיר (ללא `npm run build` כפול ב-QA) |

---

## קבצים עיקריים ב-diff

- SEO: `index.html`, `landing.css`, `main.tsx`, `mountPublicStaticShell.ts`, `generate-public-route-html.mjs`
- ניווט: `src/config/publicNav.ts`, `LandingHeader.tsx`, `LandingSections.tsx`
- גלילה/תמיכה: `PublicScrollRestoration.tsx`, `publicSupportNavigation.ts`, `LoginPage.tsx`, `ContactPage.tsx`, `LegalPage.tsx`
- שוק: `MarketPage.tsx`, `MarketPageLive.tsx`, `DealsPage.tsx`
- פריסה: `vercel.json`, `public-sitemap/index.ts`
- QA: `scripts/build-qa.mjs`, `playwright.config.ts`, `e2e/public-*.spec.ts`

**שער:** ממתין לאישורך המפורש לפני push / merge / Production / Edge.