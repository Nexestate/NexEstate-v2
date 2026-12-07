# Production Smoke — PR #11–#14

**תאריך:** 2026-12-07  
**Production URL:** https://www.nexestate.co  
**גרסת main צפויה:** `ac1e78d` (PR #14)  
**בודק:** סוכן CI (ללא סשן משתמש מחובר בפרוד)

## מפת Merge SHA

| PR | נושא | Merge SHA | בסיס |
|----|------|-----------|------|
| #11 | CRM שוכרים + ניגודיות UI | `834ad10` | VAT #10 |
| #12 | דשבורד BI, workspace שוכר, כרטיסי נכס | `4a8d3e1` | #11 |
| #13 | ניווט, ErrorBoundary, דוחות/תשלומים | `0815165` | #12 |
| #14 | יחידות KPI + כרטיסים | `ac1e78d` | #13 (+ `afafcbe` תיקון Vitest) |

## רגרסיית מע״מ (מקומי — לפני/אחרי פרסום)

| בדיקה | סביבה | תוצאה |
|--------|--------|--------|
| `rentVat.test.ts` | local Vitest | **PASS** (13) |
| `rentDisplayConsistency.test.ts` | local Vitest | **PASS** (5) |
| `brokerDashboardInsights.test.ts` | local Vitest | **PASS** (3) |
| ידני יחידות 1 / 10 / 24 | production | **NOT TESTED** (אין התחברות) |

## Production Smoke (ללא משתמש מחובר)

| תרחיש | תוצאה | הערות |
|--------|--------|--------|
| דף נחיתה `/` נטען | **PASS** | כותרת, חיפוש, קטגוריות, FAQ |
| `/login` נטען | **PASS** | טופס, Google, קישור הרשמה |
| `/broker` ללא auth | **PASS** | הפניה ל־`/login` (לא חשיפת דשבורד) |
| ניווט ברוקר חדש (סיידבר) | **NOT TESTED** | דורש התחברות |
| דוחות / תשלומים / יחידות | **NOT TESTED** | דורש התחברות |
| ErrorBoundary בעמוד | **NOT TESTED** | דורש התחברות + תרחיש שגיאה |
| החלפת Light/Dark בדשבורד | **NOT TESTED** | דורש התחברות |
| החלפת ערכת נושא באתר ציבורי | **PARTIAL** | כפתור קיים ב־DOM; לא נלחץ בסשן |

## Visual QA (ציבורי)

| מסך | תוצאה | קובץ צילום |
|-----|--------|-------------|
| נחיתה (אחרי ניווט לlogin בפועל צולם login) | **PARTIAL** | `browser-screenshots/prod-smoke-landing.png` (מכיל מסך התחברות) |

## אימות פריסה

| מקור | סטטוס |
|------|--------|
| Vercel PR #11–#14 (היסטורי) | **PASS** בזמן המיזוג |
| Vercel `main` post-`ac1e78d` | **NOT VERIFIED** בסשן (אין גישת CLI ל־team `nexus-d804`) |

## מסקנה

פרסומי #11–#14 **מאומתים חלקית**: אתר ציבורי + הגנת auth על `/broker`. **כל פונקציונליות הדשבורד (ניווט, VAT במסכים, יחידות, דוחות)** דורשת smoke עם חשבון ברוקר בפרוד — **NOT TESTED** בשלב זה.