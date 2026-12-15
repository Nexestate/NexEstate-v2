# דוח קבלה — עיצוב UX/UI ציבורי ודפי פתרונות (דצמבר 2025)

**שער:** ממתין לאישור בעלים · **אין** push / merge / Preview / Production / Edge / SQL  
**תצוגה:** http://localhost:4173  
**PR #118:** ללא שינוי · Video Studio: כבוי

---

## ממצאי בעלים ותיקונים

| ממצא | תיקון |
|------|--------|
| דרופדאון «פעיל» בלי תפריט נראה | **שורש:** `overflow-hidden` על `<nav>` חתך את הפאנל. תוקן ל-`overflow-visible` + z-index ברור ל-menu/backdrop |
| תנאי שימוש ריקים / פרטיות חלשה | טיוטות מלאות לסקירה: `/terms`, `/privacy`, `/cookies`, `/listing-terms`, `/accessibility` + באנר «טיוטה» + רישום החלטות |
| דפי פתרונות כמו תיעוד טכני | ארכיטקטורת SaaS: Hero דו-עמודות, יכולות, הדגמה, 4 שלבים, FAQ, CTA סופי |
| צילומי דשבורד ריקים | צילומים חדשים מ-`build:qa` עם נתוני הדגמה מאוכלסים + באנר Demo |
| פוטר לא מאוזן | עמודות: מותג · חיפוש · פתרונות · משפטי · יצירת קשר |

---

## כתובות לבדיקה מקומית

| עמוד | URL |
|------|-----|
| בית | http://localhost:4173/ |
| מרכז פתרונות | http://localhost:4173/solutions |
| מתווכים | http://localhost:4173/solutions/brokers |
| משרדים | http://localhost:4173/solutions/agencies |
| בעלי נכסים | http://localhost:4173/solutions/owners |
| מנהלים | http://localhost:4173/solutions/managers |
| רוכשים | http://localhost:4173/solutions/buyers |
| תנאי שימוש (טיוטה) | http://localhost:4173/terms |
| פרטיות (טיוטה) | http://localhost:4173/privacy |
| עוגיות / פרסום / נגישות | `/cookies` · `/listing-terms` · `/accessibility` |

---

## צילומי מסך

| נושא | נתיב |
|------|------|
| דרופדאון לפני/אחרי | `docs/screenshots/public/nav/dropdown-before-fix.png`, `dropdown-solutions-after.png`, `dropdown-*.png` |
| כל דפי הפתרונות | `docs/screenshots/public/solutions/*-full.png` + רוחב 390/768/1024/1920 למתווכים |
| משפטי | `docs/screenshots/public/legal/terms.png`, `privacy.png` |
| פוטר | `docs/screenshots/public/footer/home-footer.png` |
| צילומי מוצר (דמו מאוכלס) | `public/landing/solutions/*.png` |

---

## מערכת עיצוב ציבורית

קובץ: `src/components/landing/publicMarketing.css`  
טוקנים: רוחב תוכן, מקצב אנכי, כרטיסי יתרון, שלבים, FAQ, CTA סופי, מסגרת צילום, פוטר, עמוד משפטי.  
כיוון מותג: Navy / Slate / Primary Blue · RTL עברית.

---

## סטטוס משפטי

- הטיוטות **אינן** מדיניות סופית.
- רישום החלטות פתוחות: `docs/OWNER_LEGAL_DECISIONS_REGISTER_HE.md`
- אין זהות חברה / כתובת / מחירים / תקופות שמירה מומצאים.

---

## בדיקות מקומיות

| בדיקה | תוצאה |
|--------|--------|
| Vitest | **194/194** |
| `tsc -b` + build | עבר |
| `verify-public-seo-http` | **15/15** |
| Playwright desktop `workers=1` (כולל בדיקת גובה דרופדאון) | **25/25** |

**הבחנה:** מעבר טכני ≠ אישור חזותי. בוצעה בדיקת דפדפן עם צילומים לפני הדוח.

---

## מגבלות / החלטות בעלים

1. אישור חזותי של דפי פתרונות ודרופדאונים.
2. סקירה משפטית של הטיוטות + מילוי רישום ההחלטות.
3. צילומי משרד (`agencies-*`) עדיין חלקיים יחסית — ניתן לרענן בהדגמה ייעודית.
4. לאחר אישור: Preview אחד בלבד (ללא Production / Edge עד אישור נפרד).

---

## תפעול חסכוני

| מדד | ערך |
|-----|-----|
| Push | **0** |
| Preview Vercel | **0** |
| CI מרוחק | לא הופעל |
| פריסה נוספת נדרשת | Preview אחד אחרי אישור |
| חיסכון CPU | לכידת צילומים מול preview קיים; E2E ממוקד desktop; בלי rebuild אחרי כל שינוי עיצובי קטן |

**שימור hotfix קודם:** מעטפת SEO, גלילה, תמיכה, טופס פניות, עוזר, noindex לחתימה, sitemap — ללא רגרסיה מכוונת.
