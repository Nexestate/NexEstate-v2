# Storage — ביקורת תמונות נכס (Dec 2026)

## מצב לפני P0

| Bucket | public | שימוש |
|--------|--------|--------|
| `property-images` | כן (SELECT ציבורי) | כל הנתיבים — כולל נכסים מנוהלים |
| `marketing-listing-images` | מודעות יחידה | שיווק יחידה |
| `tenant-documents` | לא | מסמכי שוכר |

**סיכון:** כל מי שמחזיק URL מלא ל-`property-images` יכול לצפות גם בתמונות פנימיות ישנות.

## מצב אחרי P0 (תאימות לאחור)

| סוג | Bucket | ב-DB (`properties.images`) | גישה |
|-----|--------|----------------------------|------|
| נכס מנוהל / פרטי | `property-media-private` | `nexestate-private:{propertyId}/{file}` | signed URL + RLS |
| מודעה שפורסמה | `property-images` | `published/{propertyId}/…` → URL ציבורי | public רק תחת `published/` |
| Legacy | `property-images` | URL מלא קיים | נשאר עד העברה ידנית |

**לא בוצע:** מחיקה או העברה אוטומטית של קבצים קיימים.

## בדיקות מומלצות (QA)

- אנונימי: אין גישה ל-private bucket; `published/` כן.
- מנהל מורשה / שותף view: signed URL עובד.
- מנהל אחר: 403.
- הסרת שיתוף / פקיעת signed URL.