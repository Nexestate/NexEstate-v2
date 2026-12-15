# חבילות שחרור מאוחדות — 14.12.2026 (ללא אישור פריסה)

## סדר מוצע (לא לביצוע בלי אישור בעלים)

1. **Production safeguards + incident rollback** (קובץ held + אימות read-only בלבד אחרי ביצוע בעלים).
2. **Migrations DB** (בסדר תלות):
   - Rollback מתוקן `20261229110000` (רק אם אושר).
   - Wave B+ v2 `20261229120000`
   - Wave D `20261229101000`
   - Public inquiries `20261229130000`
   - Support messages `20261229145000`
3. **Edge**: `public-sitemap` (קיים); עדכון deploy רק באישור.
4. **Frontend יחיד**: ניווט, SEO shells, עוזר מבקרים, תמיכה בשרשור, פניות ציבוריות.
5. **אימות Preview אחד** אחרי push מאושר.

## חבילות נפרדות לסקירה

| חבילה | מסמך / היקף |
|--------|-------------|
| Incident / rollback | `docs/incidents/ROLLBACK_APPROVAL_PACKAGE_20261214.md` |
| Wave B+ | `docs/WAVE_B_PLUS_OWNER_APPROVAL_PACKAGE.md` |
| Wave D | `docs/WAVE_D_OWNER_APPROVAL_PACKAGE.md` |
| Public inquiries | מיגרציה `20261229130000` + `PublicInquiryForm` |
| Public frontend + SEO | `publicRouteMeta.json`, `generate-*-html`, ניווט |
| Support messaging | `20261229145000` + UI שרשור |

## תלות frontend ↔ DB

- פניות ציבוריות: דורשות RPC `submit_public_site_inquiry` בפרודקשן לפני הצגת טופס חי.
- תמיכה בשרשור: דורשת `append_support_ticket_message` + טבלת הודעות.
- Wave B+/D: דורשות מיגרציות מתאימות לפני UI ביצועים/הזמנות.

## PR

מומלץ PR אחד מאוחד על `feat/wave-b-d-public-dec14` לאחר קבלה מקומית — לא מיזוג אוטומטי.