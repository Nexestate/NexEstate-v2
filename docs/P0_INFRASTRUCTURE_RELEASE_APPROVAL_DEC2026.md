# NexEstate P0 — אישור פריסת תשתית (8 Dec 2026)

**Baseline אפליקציה:** `main` @ `2347329` · **Supabase prod:** `ynpdtbgmbunntckqmcaf` (read-only) · **אין פריסה לפרוד בוצעה במסמך זה.**

> **Redaction:** אין במסמך מזהי לקוח, טלפונים, שמות שוכרים או נתוני Production מזוהים. מספרים מצטטים סיכומי בדיקה בלבד.

---

## 1. אימות Production

| בדיקה | תוצאה |
|--------|--------|
| GitHub `main` HEAD | `2347329` |
| Smoke | `https://www.nexestate.co/login` → **HTTP 200** |
| מיגרציות בפרוד | לא הורצו בסשן P0; `migrations/` מוגבל לקבצים קיימים; draft מחוץ ל-auto-apply |
| Secrets ב-git | MCP token רק מ-env |
| Draft SQL | `supabase/draft/sql/` — לא ב-`supabase/migrations/` |

---

## 2. חוזים פעילים עם תאריך סיום בעבר (READ-ONLY)

**סיכום אימות (ללא זיהוי):** נמצאו **11** רשומות עם `is_active = true` ו-`end_date < current_date`. כולן ללא `terminated_date`, יחידות במצב `occupied`, ללא חוזה המשך רשום, ללא תשלומים רשומים ב-`lease_payments` בדגימה. **סכום שכ״ד חוזי מצטבר לדוגמה:** ~₪11,212/חודש — **דורש אימות עסקי** (לא הוכחה בשגיאה חשבונאית).

**הפרדה עסקית (מומלצת בתצוגה):**

| ממד | הגדרה | טיפול P0 |
|-----|--------|-----------|
| תפוסת יחידה | `unit_status` / מיפוי יחידה | **ללא שינוי אוטומטי** |
| תוקף חוזה | `end_date` מול היום | חיווי «פג תוקף (פעיל)» ב-UI |
| סטטוס שוכר CRM | שדות שוכר | נפרד מ-`is_active` של החוזה |
| המשך שכירות בפועל | נוכחות ללא חוזה חדש | הסבר + קישור לחידוש |
| הכנסה חוזית | `monthly_rent` על חוזה פעיל | KPI יחידותיות + סינון «פג (פעיל)» |
| הכנסה שנגבתה | `lease_payments` | לא מסתמכים על חוזה פג ללא תשלום |

**UI:** `/broker/leases` — פילטר `expired`, כרטיס KPI, תג «פג» + חיווי `leaseTermVisual.expired_open` (ראו `brokerMetrics.ts`).

---

## 3. כפילויות שוכרים (קבוצה אחת, 6 רשומות)

**אימות:** קבוצה אחת עם אותו מפתח טלפון (מפורט ב-runbook פנימי בלבד, לא ב-git). **5** רשומות ללא חוזים; **1** רשומת master עם חוזה פעיל אחד. מועד יצירה משותף מצביע על ייבוא/הזנה מרוכזת.

**Dry run:** `scripts/tenant-merge-dry-run.template.sql` (תבנית עם placeholders).

**מניעת הישנות (שלב עתידי, אישור נפרד):** אינדקס ייחודות חלקי `(manager_id, normalized_phone)` אחרי ניקוי.

---

## 4. Rollback — מדיניות (כל ה-PRs)

| סוג | מותר | אסור |
|-----|------|------|
| **Forward fix** | העברת Edge לגרסה קודמת; תיקון RPC; השבתת feature flag | — |
| **DB restore** | שחזור snapshot / PITR לפני migration | — |
| **«Rollback SQL» שמסיר guard** | רק **break-glass** מתועד בחירום | שימוש שגרתי — **מחזיר חולשת escalation** |

קבצי `draft/rollbacks/*` מסומנים **break-glass בלבד**, לא שלב רגיל בפריסה.

---

## 5. טבלת PRs

ראו גרסה עדכנית ב-body של כל PR לאחר סבב זה. סטטוס יעד: **READY FOR APPROVAL** רק אחרי בדיקות מצוטטות ב-PR.

---

## 6. מגבלות

NexEstate בלבד · `ynpdtbgmbunntckqmcaf` · אין שינוי prod ללא אישור נפרד · אין PII ב-git.