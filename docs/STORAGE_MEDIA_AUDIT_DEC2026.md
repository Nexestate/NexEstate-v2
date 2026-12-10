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

## הסרה מפרסום

לאחר Phase 9 final: `revokePublishedListingMedia(propertyId)` נקרא ב«הסרה מהשיווק» — מוחק אובייקטים תחת `published/{propertyId}/` ומנקה הפניות ב-`properties.images`.

## תוכנית מעבר בטוח (legacy `property-images`)

1. הרץ `node scripts/audit-property-images-readonly.mjs` (פרוד, read-only).
2. סווג: `published_prefix` | `uuid_folder_legacy` | `other_path`; ב-DB: `nexestate-private:` | `published/` | URL מלא ישן.
3. לכל נכס פעיל עם URL ישן — העתקה ל-`property-media-private` + עדכון ref (סקריפט חד-פעמי, לא אוטומטי).
4. רק לאחר 0 תלות במדיניות הגלובלית הישנה — מדיניות SELECT ציבורית רחבה על `property-images` (אם עדיין קיימת).

## בדיקות מומלצות (QA)

- אנונימי: אין גישה ל-private bucket; `published/` כן.
- מנהל מורשה / שותף view: signed URL עובד.
- מנהל אחר: 403.
- הסרת שיתוף / פקיעת signed URL.