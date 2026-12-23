# בדיקת בעלים — 22.12.2026

#215 פורסם לפרודקשן ב-23.12.2026. אין שינוי בנתונים העסקיים.

## קישורים ישירים

אתר חי אחרי #215:

- לוח בקרה: https://www.nexestate.co/broker
- נכסים: https://www.nexestate.co/broker/properties
- שוכרים: https://www.nexestate.co/broker/tenants
- חוזים: https://www.nexestate.co/broker/leases
- יחידות: https://www.nexestate.co/broker/units
- ייבוא חוזה: https://www.nexestate.co/broker/lease-import
- תשלומים: https://www.nexestate.co/broker/payments
- דוחות: https://www.nexestate.co/broker/reports
- לידים: https://www.nexestate.co/broker/leads
- תחזוקה: https://www.nexestate.co/broker/maintenance
- התראות: https://www.nexestate.co/broker/notifications
- הגדרות: https://www.nexestate.co/broker/settings

תצוגה מקומית אחרי השינויים:

- לוח בקרה: http://localhost:4173/broker
- נכסים: http://localhost:4173/broker/properties
- שוכרים: http://localhost:4173/broker/tenants
- חוזים: http://localhost:4173/broker/leases
- יחידות: http://localhost:4173/broker/units
- ייבוא חוזה: http://localhost:4173/broker/lease-import
- תשלומים: http://localhost:4173/broker/payments
- דוחות: http://localhost:4173/broker/reports
- לידים: http://localhost:4173/broker/leads
- תחזוקה: http://localhost:4173/broker/maintenance
- התראות: http://localhost:4173/broker/notifications
- הגדרות: http://localhost:4173/broker/settings

תצוגה לפני השינויים (`main` אחרי #214):

- http://localhost:4174/broker
- http://localhost:4174/broker/properties
- http://localhost:4174/broker/tenants
- http://localhost:4174/broker/leases
- http://localhost:4174/broker/payments

אתר חי: https://www.nexestate.co

## צילומי לפני ואחרי

| מסך | לפני | אחרי |
|---|---|---|
| לוח בקרה | `docs/owner-review/before-dashboard.png` | `docs/owner-review/after-dashboard.png` |
| נכסים | `docs/owner-review/before-properties.png` | `docs/owner-review/after-properties.png` |
| שוכרים | `docs/owner-review/before-tenants.png` | `docs/owner-review/after-tenants.png` |
| חוזים | `docs/owner-review/before-leases.png` | `docs/owner-review/after-leases.png` |
| תשלומים | `docs/owner-review/before-payments.png` | `docs/owner-review/after-payments.png` |
| יחידות | — | `docs/owner-review/after-units.png` |
| ייבוא חוזה | — | `docs/owner-review/after-lease-import.png` |

## תרחישי בדיקה

1. התחברות הדגמה `broker` — לוח הבקרה נטען, מדדי ההירו לחיצים, בלי כרטיסי KPI כפולים.
2. נכסים מנוהלים — כותרת אחת בלבד בראש המסך, בלי כותרת כפולה בגוף העמוד, כרטיסי נכס קריאים.
3. שוכרים / חוזים / יחידות / תשלומים — באנר תיק גלובלי בשורה אחת; תשלומים מסומנים כמצב הדגמה.
4. לידים — באנר «מצב הדגמה» מופיע; הנתונים אינם מוצגים כפרודקשן.
5. ייבוא חוזה — העלאת מסמך סינתטי, מעבר לשלבי התאמה/בדיקה/אישור. השמירה נשארת טיוטה מקומית. חוזה עסקי לא נוצר.
6. בשלב האישור מופיעה תוכנית שמירה אטומית: שדות לא מאושרים ותשלומים לא נכתבים, ומוצגת רשימת השדות שנשארים ללא שינוי.
7. אחרי תיקון ידני של שדה בייבוא, מופיעים התיקונים הקודמים ליד הערך. השמירה נשארת בטיוטה המקומית.
8. דוחות — כשאין שורות תשלום, מדד הפיגור מציג «—» ולא אפס מטעה.
9. תחזוקה — באנר מצב הדגמה/מקומי מופיע; אין הצגה כנתוני פרודקשן.
10. התראות והגדרות נפתחות בלי שגיאה.
11. אין לשנות את 29 החוזים הקיימים ואין להפעיל ספק AI חיצוני.
