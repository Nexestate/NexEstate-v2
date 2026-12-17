# סבב A — אמינות שליחה חוזרת לפניות ציבוריות

## סטטוס
**COMPLETED — Production UAT PASS** (17.12.2026)

| רכיב | ערך |
|------|-----|
| Merge SHA | `170717c53a1ead9834c9159b9faac2113d6605c9` |
| HEAD תוכן | `58037bb3941772ec079c0ca7d30e5f53f6d77737` |
| מיגרציה | `20261229161100` מיושמת |
| Edge | `notify-public-inquiry` **v3**, `verify_jwt=true` |
| UAT inquiry | `7f398aa2-a727-4165-95b0-f968be764235` |

## שורש התקלה
מיגרציה `20261229161000` לא אפשרה ל־`p_retry` לתפוס ערוצים עם סטטוס `NULL`. לחיצת אדמין הגיעה ל־Edge (HTTP 200) אך לא נשלח מייל; נרשם רק `inapp_notified_at`. ה־UI הציג הצלחה מדומה.

## תיקון שפורסם
| רכיב | שינוי |
|------|--------|
| DB | `61100` — retry כולל NULL; לא נוגע ב־`sent_to_provider`; stale+Idempotency בתוך 24ש׳; אחרי פקיעה ללא `provider_id` → `delivery_uncertain` |
| Edge | outcomes מפורשים; אין success מטעה; דילוג כתיבת inapp ב־retry no-op |
| FE | busy פר־שורה; confirm; גלילת `main`; תוויות עבריות |

## UAT פרודקשן (בעלים + אימות RO)
- לפני: שני ערוצים «טרם נשלח»
- אחרי: שני ערוצים `sent_to_provider`
- provider IDs נפרדים: visitor `01a2835f-c720-…` · admin `01a2835f-c80b-…`
- Edge: OPTIONS 200 + **POST 200** יחיד (~09:40:21 UTC / 11:40 IST)
- `inapp_notified_at` נשאר `08:34:56` (אין כפילות התראה פנימית)
- Gmail: מייל אישור התקבל בפועל
- `b0b36f9c-…` ו־`fdef358c-…` ללא שינוי

## חסימת QA
`phase1.qa.admin@nexestate.co` — Ban עד **2026-12-24 08:38:47 UTC** → סבב E.

## סדר המשך
**A COMPLETED** → E → B → C → D  
