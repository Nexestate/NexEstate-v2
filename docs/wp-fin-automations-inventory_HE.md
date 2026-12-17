# WP-FIN — אוטומציות כספים (Inventory קצר)

**ענף:** `feature/finance-automations-functional-wave` · **סטטוס:** DEVELOPMENT (לא COMPLETED)  
**מטרה:** מיפוי יכולות קיימות + ממשק הגדרות מקומי ללא כתיבות שרת שמשנות כסף.

## קיים בקוד

| אזור | רכיב / שירות | הערות |
|------|--------------|--------|
| כרטסת נכס | `PropertyFinancePanel` | מאחורי `VITE_ENABLE_FINANCE_LEDGER` (כבוי בפרוד כברירת מחדל) |
| תשלומי שכירות | `ManagedPaymentsSection` · `lease_payments` | נפרד מהכרטסת — אין כפל ספירה |
| דוחות | `ReportsPage` · `brokerDashboardInsights` | תשלומים באיחור, חוזים לסיום, ייצוא CSV |
| Edge כספים | `payment-webhook`, `init-payment-session`, `issue-invoice` | **לא** לפרוס / Secrets מעבר לאישור |
| דגלים | `productCapabilities` | ledger · tenant modules — literal `true` בלבד |

## פערים (תכנון אוטומציות)

- התראות סיום חוזה / חוב — אין Cron/Edge `check-alerts` ב-repo.
- חשבוניות AI / iCount — **אסור** ב-NexEstate ללא אישור נפרד.
- העדפות אוטומציה פר-משתמש ב-DB — SQL held `20261217200000_finance_automation_prefs_held.sql` (**לא להחיל בפרוד**).

## מה נוסף בענף זה

- `/broker/settings/finance-automations` — `financeAutomationPrefsService` + `financeAutomationsEngine` (dry-run: חוזים, תשלומים, חוב, הצמדה, אופציות).
- רצועת יכולות בדף דוחות + כפתור סימולציה בהגדרות.
- בדיקות יחידה לסורקים, העדפות, ומנוע dry-run.

## קבלה לשלב הבא

- [ ] אפיון אירועים מול `notifications` (WP-D) לפני שליחה אמיתית  
- [ ] אישור בעלים לפני ledger בפרוד / Edge תשלום  
- [ ] אין COMPLETED עד Cron מבוקר + UAT