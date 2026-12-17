# Sprint D — מערכת התראות (Discovery)

**סטטוס:** Discovery · reuse לפני בניה מחדש  
**תלויות רכות:** אירועי C1/C2; התשתית חייבת לשרת גם חוזים/כספים/תחזוקה

## Inventory קיים (לא לפתח מחדש)
- טבלה `notifications` + realtime (`useRealtimeNotifications`)
- דפי Broker/Buyer Notifications
- Admin: `/admin/notifications` כ־Placeholder
- הגדרות broker: טאב התראות בסיסי

## יעדי מוצר
1. מרכז התראות פנימי לאדמין (לא Placeholder).  
2. אירועים: פנייה חדשה · תשובת לקוח (C2) · כשל משלוח · (עתיד) חוזה/כספים/תחזוקה.  
3. נקרא / לא נקרא · סינון · מניעת כפילויות (idempotent event key).  
4. העדפות משתמש (אופציונלי לשלב 1 — schema מוכן).  
5. הודעות ידידותיות למשתמש; פירוט טכני למנהלים מורשים בלבד.  
6. הבחנה בין תחזוקה מתוכננת לתקלה בלתי צפויה (שדה `severity_kind`).

## ארכיטקטורה מוצעת
- `notification_events` (או הרחבת `notifications`) עם `source`, `dedupe_key`, `severity`, `entity_type/id`.  
- פונקציית שרת `emit_notification(...)` SECURITY DEFINER + require_active_user היכן שרלוונטי.  
- מפיקים: Edge A/C1/C2 · RPC · jobs עתידיים.  
- FE: Admin Notifications Center + badge ב־header הקיים.

## קריטריוני קבלה Dev
- [ ] מיפוי עמודות קיימות מול מודל חדש (ללא שבירה)  
- [ ] Spec אירועים ראשונים (inquiry + delivery_failed)  
- [ ] UI אדמין בסיסי בענף  
- [ ] בדיקות dedupe  

## מגבלות
אין push חיצוני (מייל/SMS) בשלב D הראשון ללא אישור נפרד.
