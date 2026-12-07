# NexEstate — Master Work Progress (Dec 2026)

עדכון שוטף. דוח מלא (סעיף 22) יופק בסיום הסבב.

## Baseline

- **main @** `834ad10` (+ PR #11 merged) → עדכון בעת מיזוג הבא
- **Production:** https://www.nexestate.co
- **Vercel:** nexestate_v2 / nexus-d804

## פרסומים (ממוזגים)

| PR | תיאור | Merge SHA | סטטוס פרוד |
|----|--------|-----------|------------|
| #10 | מע״מ גלובלי | `0a0c3c7` | פורסם |
| #11 | CRM שוכרים + ניגודיות UI | `834ad10` | פורסם |

## בעבודה (ענף נוכחי)

### `feat/dashboard-tenant-workspace-properties`

- [x] דשבורד ברוקר: KPI מורחב, הכנסה לפי נכס, חוזים לסיום, תשלומים באיחור/ממתין (`brokerDashboardInsights`)
- [x] פרטי שוכר: לשוניות (סקירה, חוזים, תשלומים, מסמכים, הערות) + WhatsApp/טלפון
- [x] נכסים: כרטיסים עם תמונה, תצוגת טבלה, `ManagedPropertyCard`
- [x] בדיקות: 47/47, build OK
- [ ] PR + מיזוג לאחר Vercel

## שלבי Master Task

| שלב | סטטוס | הערות |
|-----|--------|--------|
| A אבטחה PR #3–#7 | IN_PROGRESS | #3 Vercel fail — rebase נדרש; אין deploy Edge/DB |
| B Schema/Storage | BLOCKED / PREP | #6 draft; MCP read-only |
| C שוכרים | PARTIAL | #11 CRM; workspace tabs ב-PR הנוכחי |
| D מע״מ מפורש | PREP | docs בלבד, ללא migration |
| E נכסים/יחידות | IN_PROGRESS | כרטיסי נכס ב-PR הנוכחי |
| F חוזים | NOT_STARTED | |
| G פיננסי/דוחות | PARTIAL | דשבורד תשלומים; Reports בהמשך |
| H דשבורד BI | IN_PROGRESS | PR הנוכחי |
| I מסמכים/חתימות | NOT_STARTED | |
| J CRM | NOT_STARTED | |
| K Admin/Buyer | NOT_STARTED | |
| L UI/UX גלובלי | IN_PROGRESS | theme + tables + KPI |
| M מובייל | PARTIAL | כרטיסי שוכר/נכס |
| N אתר ציבורי | NOT_STARTED | |
| O שגיאות/ניטור | NOT_STARTED | |
| P ביצועים | NOT_STARTED | |
| Q QA מלא | PARTIAL | unit tests; E2E NOT TESTED |

## PRs אבטחה פתוחים

| PR | נושא | CI | פריסה |
|----|------|-----|--------|
| #3 notify-share | Edge + migration | FAILURE (ישן) | ממתין rebase + אישור |
| #4 role guard | migration כפול | OK | לא למזג — #7 עדיף |
| #5 signing RPC | | OK | אישור DB |
| #6 schema baseline | | OK | draft |
| #7 profiles.role | | OK | אישור migration |

## חסימות

- כפילויות שוכרים SQL בפרוד: BLOCKED (MCP/OAuth)
- Migrations/RLS/Auth/Edge prod: דורש אישור בעלים

## QA אחרון

| בדיקה | תוצאה |
|--------|--------|
| Vitest | PASS 47 |
| Build | PASS |
| VAT auto | PASS |
| Production smoke | NOT TESTED (סשן) |
| Manual VAT 1/10/24 | NOT TESTED |