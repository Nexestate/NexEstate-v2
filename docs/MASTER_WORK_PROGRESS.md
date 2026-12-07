# NexEstate — Master Work Progress (Dec 2026)

עדכון שוטף. דוח מלא (סעיף 22) יופק בסיום הסבב.

## Baseline

- **main @** `afafcbe` (PR #13 + תיקון Vitest ב-vite.config)
- **Production:** https://www.nexestate.co
- **Vercel:** nexestate_v2 / nexus-d804

## פרסומים (ממוזגים)

| PR | תיאור | Merge SHA | סטטוס פרוד |
|----|--------|-----------|------------|
| #10 | מע״מ גלובלי | `0a0c3c7` | פורסם |
| #11 | CRM שוכרים + ניגודיות UI | `834ad10` | פורסם |
| #12 | דשבורד BI, workspace שוכר, כרטיסי נכס | `4a8d3e1` | פורסם |
| #13 | ניווט, ErrorBoundary, דוחות/תשלומים | `0815165` | פורסם |
| — | תיקון `vitest/config` ל-CI | `afafcbe` | פורסם |

## בעבודה (ענף נוכחי)

### `feat/units-kpi-cards`

- [x] יחידות: KPI StatCard + `ManagedUnitCard` + מעבר כרטיסים/טבלה
- [ ] PR + מיזוג

## הושלם לאחרונה

### PR #13 + אבטחה #3

- סיידבר מקובץ: נדל״ן / פיננסי / עסקי / מסמכים
- ErrorBoundary בעברית
- PR #3: Vercel **PASS** לאחר merge main + `vitest/config` (מיזוג Edge עדיין דורש אישור)

## שלבי Master Task

| שלב | סטטוס | הערות |
|-----|--------|--------|
| A אבטחה PR #3–#7 | IN_PROGRESS | #3 CI — נבדק מחדש; אין deploy Edge/DB בפרוד |
| B Schema/Storage | BLOCKED / PREP | #6 draft; MCP read-only |
| C שוכרים | PARTIAL | #11 CRM + #12 workspace tabs |
| D מע״מ מפורש | PREP | docs בלבד, ללא migration |
| E נכסים/יחידות | IN_PROGRESS | #12 נכסים; יחידות ב-PR הנוכחי |
| F חוזים | PARTIAL | ניווט + redirect leases→tenants |
| G פיננסי/דוחות | IN_PROGRESS | דוחות/תשלומים ב-PR הנוכחי |
| H דשבורד BI | PARTIAL | #12 Home; דוחות משודרגים |
| I מסמכים/חתימות | NOT_STARTED | הסכמים בניווט; כספת מלאה בהמשך |
| J CRM | PARTIAL | LeadsPage לקוחות+לידים |
| K Admin/Buyer | NOT_STARTED | |
| L UI/UX גלובלי | IN_PROGRESS | ניווט + ErrorBoundary + StatCards |
| M מובייל | IN_PROGRESS | bottom nav מורחב |
| N אתר ציבורי | NOT_STARTED | |
| O שגיאות/ניטור | STARTED | ErrorBoundary; ניטור חיצוני לא |
| P ביצועים | NOT_STARTED | chunk warning ב-build |
| Q QA מלא | PARTIAL | 47 unit; E2E NOT TESTED |

## PRs אבטחה פתוחים

| PR | נושא | CI | פריסה |
|----|------|-----|--------|
| #3 notify-share | Edge + migration | **PASS** (Vercel) | אין Edge prod ללא אישור |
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