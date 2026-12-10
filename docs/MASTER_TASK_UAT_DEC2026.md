# Master Task — Production UAT (Dec 2026)

## 1. שליחת הסכם במייל — שורש תקלה

| | |
|---|---|
| **לפני** | Frontend קרא ל-`send-email`; בפרודקשן הפונקציה **לא הייתה deployed** (רשימת Edge: אין `send-email` / `get-signing-link`). התוצאה בדפדפן: `Failed to fetch`. |
| **תיקון** | Edge Function חדש `send-signing-link` (JWT + בדיקת `broker_id` + Resend + הודעות בעברית). `invokeEdgeFunction` משופר (URL אחיד, `success:false`, fallback fetch). UI: WhatsApp, העתקה, פירוט ל-admin בלבד. |
| **פריסה** | נדרש: `supabase functions deploy send-signing-link send-email get-signing-link --project-ref ynpdtbgmbunntckqmcaf` (הסוכן נחסם על `edge_functions_write` — להריץ מ-CI/חשבון עם הרשאה). |
| **אימות חי** | ממתין לפריסת Edge + `RESEND_API_KEY` / `RESEND_FROM_EMAIL` מאומתים ב-Supabase secrets. |

## 2. שיווק יחידות → Supabase

| | |
|---|---|
| **לפני** | טיוטות ב-`localStorage` בלבד (PR #57). |
| **מימוש** | `marketingListingService.ts`, טעינה/שמירה ב-`UnitListingDraftModal`, סטטוס ב-`UnitMarketingButton` + `useUnitMarketingListing`. טבלה קיימת בפרודקשן (anon → 42501). |
| **בדיקות** | Playwright דמו: `unit-marketing-draft.spec.ts` 3/3. UI→DB מלא דורש משתמש אימות + נתוני QA סינתטיים (לא בוצע שליחה לפרסום אמיתי). |

## 3. Finance + Renewal

| | |
|---|---|
| **סטטוס** | דגלים ב-Vercel עדיין FALSE. E2E משולב: להריץ `scripts/local-renewal-integrated-e2e.mjs` על קוד עדכני לפני GO. |
| **GO** | רק אחרי 17/17 + Edge חתימה עברית בפרוד + הפעלת **שני** הדגלים יחד + redeploy. |

## 4–7. הסכמי תיווך / KPI / נכס מנוהל / UX

| פריט | סטטוס |
|------|--------|
| אשף הסכם (סוגי עסקה, CRM, עמלה+מע״מ, תצוגה מקדימה) | `BrokerageAgreementSteps` + `brokerageCommission.ts` — בשימוש ב-`CreateSigningLinkModal` |
| KPI אחיד | `StatCard` — גובה, `loading`, `active`, גריד |
| KPI לחיצים (יחידות) | סינון + תג + גלילה + `kpi-units-filter.spec.ts` |
| נכס מנוהל מדורג | לא הושלם במלואו — `PropertyFormModal` קיים; שלבי הרשאות/פיננסים מלאים בהמשך |

## PR / SHA

- ענף: `feat/master-uat-dec2026`
- מיזוג / פריסה: לאחר CI + פריסת Edge

## חסר

- פריסת Edge בפרודקשן (הרשאות CLI)
- אימות מייל חי אחרי Resend
- E2E UI→DB שיווק עם JWT
- אודיט KPI בכל המסכים (רק יחידות הושלם עמוק)
- טופס נכס מנוהל 6 שלבים
- הפעלת Finance + Renewal ב-Vercel