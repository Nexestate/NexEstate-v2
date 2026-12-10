# מוכנות שחרור — NexEstate (Dec 2026)

**Production baseline (pre-merge):** PR #75 · `0dbf29a` · `verify-production-phase9.mjs` **PASS**

| מודול | פיתוח | בדיקות שהורצו | תוצאה | Production | חסימה |
|--------|--------|----------------|--------|-------------|--------|
| **אימות Production** | — | `verify-production-phase9.mjs` | **PASS** (`0dbf29a`) | SHA מיושר ל-main | — |
| **Supabase Local** | `local-db-full-bootstrap.mjs` | reset לוקאלי + schema + migrations | **39/39 OK** | — | — |
| **Storage P0** | private + published + revoke | `local-property-media-security.mjs` | **18/18 PASS** | audit read-only (דגימה) | legacy public `property-images` — תוכנית מעבר (לא חוסם Marketing) |
| **העלאת תמונות** | partial upload + UI | `phase9-property-gallery-full` | **3/3 PASS** | — | — |
| **מכירות פומביות** | LIVE=false | `local-auction-infra.mjs` | **6/6 PASS** | — | מכרז חי — עתידי (לא חוסם) |
| **Buyer visual** | `RentDisplayProvider` ב-`DashboardLayout` | Playwright `phase8-visual-buyer` | **18/18 PASS** | ללא קריסה ב-QA מקומי | — |
| **Broker portfolio + KPI** | סקירת תיק + סינון + drill-down | `phase9-broker-portfolio-kpi` (3) | **3/3 PASS** | Owner UAT mobile — לבדוק אחרי deploy | — |
| **Vitest** | — | 146 tests | **PASS** | — | — |
| **Broker visual core** | — | `phase8-visual-core` chromium+webkit | **196/196 PASS** | — | — |
| **Admin/Landing visual** | spec | `phase8-visual-admin-landing` (9) + core matrix | **9/9 PASS** (admin/landing); dark/WebKit מורחב ב-core | — | מטריצת admin dark/WebKit ייעודית — backlog קל |
| **PDF** | 6 samples ב-`docs/screenshots/phase8/pdf-samples/` | קיימים (~KB), פונט מוטמע | **אין שינוי נדרש** בסבב | — | ביקורת ידנית ב-viewer מומלצת לפני חתימות חדשות |
| **אינטגרציות** | adapters | `INTEGRATIONS_READINESS_DEC2026.md` | ללא סליקה אמיתית | Edge deployed | credentials חיצוניים — שלב Billing |

## שורש קריסת Buyer (P0)

- **סימפטום:** `שגיאה באפליקציה` (ErrorBoundary ב-`providers.tsx`) ב-`/buyer` — ללא `<main>`.
- **שורש:** `DashboardLayout` טוען `EntityDetailModal` לכל התפקידים; המודל קורא `useRentDisplay()` בעוד ש-`RentDisplayProvider` עטף רק את `BrokerDashboard`.
- **תיקון:** `RentDisplayProvider` ב-`DashboardLayout` (עם `userId`); הוסר כפילות מ-`BrokerDashboard`.

## סקירת תיק + KPI (Owner UAT)

- כותרת תיק מציגה שם נכס בודד / ספירת נכסים / סינון `?property=`.
- KPI בלוח בקרה מנווטים לרשימות (`to`) עם הקשר נכס; כפתורי Quick Add נשארים בגיבור בלבד.
- תיקון באג JSX: שמות קומפוננטה באות קטנה מנעו רינדור כותרת התיק.

## GO / NO-GO — Marketing & AI

| החלטה | **GO** (לאחר merge PR סבב זה + אימות Vercel SHA) |
|--------|-----------------------------------------------------|
| חסימות אמיתיות שנותרות | מכרזים חיים; סליקה אמיתית; credentials אינטגרציה בפרוד; ניקוי legacy storage URLs (מדיניות קיימת) |
| לא כלול בסבב | `FUTURE_MARKETING_AI_ROADMAP.md`, Supabase נוסף, `db push` גורף, נתונים עסקיים קיימים |