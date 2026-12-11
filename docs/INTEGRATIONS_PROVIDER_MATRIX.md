# NexEstate — מפת ספקי אינטגרציה (מחקר טכני)

**עקרון:** אין ספק חובה · אין ברירת מחדל מחוברת · CRM פנימי הוא מקור האמת · סטטוס מימוש = רק אחרי Adapter + בדיקות מקומיות.

**Baseline:** `main` @ `1371a2a` · **עדכון:** 2026-12-09

| סימון יכולת | משמעות |
|-------------|--------|
| **מאומת (תיעוד)** | מופיע בתיעוד רשמי — לא נבדק ב-NexEstate |
| **לא אומת** | לא נמצא במקור רשמי בסבב זה |
| **לא נתמך** | לא רלוונטי / לא זמין לפי תיעוד |
| **מימוש NexEstate** | `בקרוב` עד Adapter אמיתי; `mock_local` לבדיקות בלבד |

---

## 1. חשבוניות והנהלת חשבונות

### Morning (חשבונית ירוקה / Green Invoice)

| שדה | ערך |
|-----|-----|
| קטגוריה | Accounting |
| תיעוד רשמי | [developers.morning.co/api](https://developers.morning.co/api) |
| Authentication | OAuth 2.0 client_credentials — `POST https://api.morning.co/idp/v1/oauth/token` |
| Sandbox | נפרד מפרוד — רישום לסביבת בדיקות (תיעוד עזרה: יצירת מפתח API) |
| מסמכים | REST `POST /documents` (סוגי מסמך לפי חשבון וסוג עסק — לבדוק ב-OpenAPI) |
| Webhooks | לפי תיעוד Morning — **לא אומת** בסבב זה |
| עלויות | מנוי Best ומעלה למפתח API (תיעוד עזרה) |
| ישראל | כן |
| מורכבות | בינונית–גבוהה (OAuth + סוגי מסמך) |
| מימוש NexEstate | **בקרוב** |

### iCount

| שדה | ערך |
|-----|-----|
| קטגוריה | Accounting |
| תיעוד רשמי | [apiv3.icount.co.il](https://apiv3.icount.co.il/) (API v3) |
| Authentication | לפי תיעוד iCount API — **מאומת (תיעוד)** קיים, פרטים בפורטל |
| Sandbox | לפי תנאי חשבון — **לא אומת** |
| מימוש NexEstate | **בקרוב** — **אין** שימוש בתשתיות Insytix |

### SUMIT (חשבוניות / סליקה)

| שדה | ערך |
|-----|-----|
| קטגוריה | Accounting + Payments (משולב אצל ספק) |
| תיעוד | אתר SUMIT — **לא אומת** במלואו בסבב זה |
| מימוש NexEstate | **בקרוב** |

---

## 2. סליקה ותשלומים

### GROW (לשעבר Meshulam)

| שדה | ערך |
|-----|-----|
| קטגוריה | Payment |
| תיעוד רשמי | [developers.grow.business/reference](https://developers.grow.business/reference) |
| Authentication | `userId` + `pageCode` (עסק ישיר); פלטפורמות: גם `APIKey` |
| Sandbox | `https://sandbox.meshulam.co.il/api/light/server/1.0` — **מאומת (תיעוד)** |
| Production | `https://secure.meshulam.co.il/api/light/server/1.0` |
| תשלום חד-פעמי | `createPaymentProcess` — **מאומת (תיעוד)** |
| חוזר / הו״ק | Token / סוגי תשלום — ראה Payment Types — **לא אומת** בקוד NexEstate |
| Bit / Apple Pay / Google Pay | תיעוד: Bit/Google/Apple ללא Sandbox ייעודי; PayBox sandbox לא זמין — **מאומת (תיעוד)** |
| Webhooks | Server update + `ApproveTransaction` — **מאומת (תיעוד)** |
| מימוש NexEstate | **בקרוב**; `mock_local` מתוכנן ל-QA |

### Cardcom / PayPlus / Tranzila

| ספק | תיעוד | מימוש NexEstate |
|-----|--------|-----------------|
| Cardcom | אתר מפתחים Cardcom — **לא אומת** בסבב זה | **בקרוב** |
| PayPlus | [docs.payplus.co.il](https://docs.payplus.co.il/) — קיים פורטל | **בקרוב** |
| Tranzila | תיעוד Tranzila — **לא אומת** | **בקרוב** |

---

## 3. תקשורת

| ערוץ | מצב NexEstate | הערות |
|------|----------------|--------|
| אימייל | Resend דרך Edge Functions קיים | לא אינטגרציה אופציונלית |
| WhatsApp | פתיחת `wa.me` עם טקסט — לא שליחה אוטומטית | |
| SMS | **בקרוב** | אין Adapter |

---

## 4. CRM / אוטומציה (עתיד בלבד)

| ספק | מטרה עתידית | מימוש נוכחי |
|-----|-------------|-------------|
| Monday.com | סנכרון אופציונלי | **לא מתחילים** — ארכיטקטורה פתוחה בלבד |
| Make / Zapier / Webhooks | אוטומציות | **בקרוב** — registry בלבד |

---

## 5. ממשקי Adapter (קוד)

| ממשק | קובץ | סטטוס |
|------|------|--------|
| `PaymentProvider` | `src/lib/integrations/paymentProvider.ts` | טיפוסים + Mock |
| `AccountingProvider` | `src/lib/integrations/accountingProvider.ts` | טיפוסים + Mock |
| `MessagingProvider` | `src/lib/integrations/messagingProvider.ts` | טיפוסים בלבד |
| `AutomationProvider` | — | **בקרוב** |
| `CrmProvider` | — | **עתיד** — ללא פיתוח פעיל |

Credentials: רק בצד שרת (Edge / טבלת חיבורים מוצפנת) — **לא** ב-frontend.

---

## 6. בדיקות QA מתוכננות (Mock)

ראה מפרט המאסטר §24 — webhook כפול, סכום לא תואם, ספק מנותק, הפרדת לקוחות. מתבצע לאחר `mock_local` adapters ו-Finance Phase B מקומי.
---

## 7. נכסי מותג (לוגואים) — public/integrations/

כל לוגו נלקח מהאתר הרשמי של הספק עצמו (favicon / app icon / לוגו שמוגש מהדומיין שלו), ללא שינוי, ומוצג על משטח לבן כדי לשמור על קריאות במצב כהה.

| קובץ | ספק | מקור |
|------|-----|------|
| morning.png | Morning (חשבונית ירוקה) | greeninvoice.co.il — favicon 192px |
| icount.svg | iCount | icount.co.il — avicount.svg |
| sumit.png | SUMIT | sumit.co.il — webclip (CDN של האתר) |
| grow.svg | GROW (Meshulam) | grow.business — logo-icon.svg |
| cardcom.svg | Cardcom | cardcom.solutions — avicon-cardcom.svg |
| payplus.png | PayPlus | payplus.co.il — payplus-apple-icon.png |
| 	ranzila.webp | Tranzila | tranzila.com — 	ranzila-logo-paytech.webp |

הלוגואים משמשים לזיהוי הספק בלבד ואינם מרמזים על שותפות או חיבור פעיל.

## 8. מצבי תצוגה בכרטיס אינטגרציה

נגזרים ב-deriveIntegrationState (src/lib/integrations/integrationPresentation.ts) רק מנתוני שרת:

| מצב | תנאי |
|-----|------|
| בקרוב | providerStatus = coming_soon (כולל ctive/sandbox_tested ללא evidence) |
| לא מחובר | אין שורה, או disconnected ללא שגיאה |
| שגיאת חיבור | status = 'error' או last_error קיים |
| מחובר · Sandbox | connected + credentials_environment = 'sandbox' + נבדק ב-90 הימים האחרונים |
| מחובר | connected + production + נבדק ב-90 הימים האחרונים |
| נדרשת פעולה | connected ללא last_tested_at או בדיקה ישנה מ-90 יום |
