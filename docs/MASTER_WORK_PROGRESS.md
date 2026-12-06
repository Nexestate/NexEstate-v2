# NexEstate — Master Work Progress (Dec 2026)

עדכון אוטומטי במהלך סבב העבודה. דוח בוקר מלא יופק בסיום.

## Baseline

- **main @** `0a0c3c7` (PR #10 merged)
- **Production:** https://www.nexestate.co

## PRs פתוחים קיימים (לפני סבב)

| PR | נושא | הערה |
|----|------|------|
| #3 | notify-share | Vercel CI FAILURE — דורש תיקון |
| #4 | profiles role guard migration | כפילות מול #7 |
| #5 | Signing RPC | ממתין לאישור פריסה DB |
| #6 | Schema baseline | Draft / export חסום |
| #7 | profiles.role guard | מועמד עיקרי לאבטחה |

## עבודה שבוצעה בסבב זה

### feat/tenant-crm-and-ui-contrast (בהכנה)

- CRM שוכרים: עמודות שכ״ד (מנגנון מרכזי `leaseRentDisplay`), חוזים פעילים, סיום חוזה, מחזור, סינון ומיון, pagination, כרטיסי מובייל.
- ניגודיות Dark mode + טבלאות + KPI cards.

## חסימות

- מיגרציות / RLS / Auth / Edge בפרוד — דורש אישור נפרד.
- איחוד שוכרים / backfill מע״מ — דורש אישור.
- MCP Supabase read-only — שאילתת כפילויות בפרוד דורשת OAuth ידני או הרשאות.

## QA (סבב נוכחי)

| בדיקה | סטטוס |
|--------|--------|
| Vitest | PASS (44) |
| Build | PASS |
| VAT regression tests | PASS (אוטומטי) |
| Production manual VAT | NOT TESTED (דורש התחברות בעלים) |