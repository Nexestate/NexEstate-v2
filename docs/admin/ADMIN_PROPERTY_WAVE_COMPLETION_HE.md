# ניהול נכסים באדמין — סיכום גל functional wave

## מה עובד (FE)

- `/admin/properties` — רשימה, חיפוש, ריק, שגיאה, רענון (RTL).
- `/admin/properties/:id` — drill-down: סקירה, יחידות read-only, חוזים, שוכרים (PII מוסתר בצפיית פלטפורמה), שיתופים, כספים (כרטסת רק עסק + Finance Ledger).
- שערים `platform_inspect` / `business_delegate`; קישור למרחב ברוקר רק בהרשאת עסק.
- יומן סשן לצפיית פלטפורמה + קריאת `admin_list_action_audit` (סינון לפי נכס).

## דורש שרת

- RPC לרישום `admin_property_inspect` ב־`admin_action_audit` (אין INSERT מצד לקוח).

## בדיקות

`npm run test -- --run src/lib/adminPropertyAccess.test.ts src/lib/adminPropertyOccupancy.test.ts src/lib/adminPropertyInspectAudit.test.ts src/lib/services/adminPropertyDrilldownService.test.ts`