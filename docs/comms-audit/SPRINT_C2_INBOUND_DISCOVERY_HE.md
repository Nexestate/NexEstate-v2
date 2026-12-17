# Sprint C2 — קליטת תשובות מייל (Discovery)

**סטטוס:** Discovery / Spec · **אין Webhook בפרודקשן · אין שינוי DNS ללא אישור**  
**תלויות:** C1 Edge+טבלאות יציבים · UAT send אינו חוסם אפיון  
**יעד:** שיוך תשובות נכנסות לפנייה/שרשור עם אבטחה מלאה

## מטרה
לאפשר ללקוח לענות למייל מענה צוות, והתשובה תופיע בשרשור התמיכה — ללא לולאות, ללא spoofing, ללא כפילויות.

## אפשרויות ספק (לבחירה באישור)
| אפשרות | יתרון | חיסרון |
|--------|--------|--------|
| Resend Inbound + webhook | כבר בשימוש ב־outbound | DNS MX / domain setup |
| ספק Inbound אחר | גמישות | אינטגרציה חדשה + עלות אפשרית |

## ארכיטקטורה מוצעת (טיוטה)
1. Edge `support-inbound-email` (verify_jwt=false + **חתימת webhook חובה**, fail-closed).  
2. אימות חתימה (Resend signing secret) לפני כל עיבוד.  
3. חילוץ `In-Reply-To` / `References` / `+tag` בכתובת לשיוך `support_outbound_replies.id` או inquiry id.  
4. טבלה `support_inbound_messages` (idempotency_key = provider event id).  
5. כתיבת הודעה לשרשור מתאים (public inquiry / registered ticket).  
6. סטטוס מסירה אמיתי נפרד מ־`sent_to_provider`.  
7. קבצים מצורפים → Storage פרטי + סריקת סוג/גודל · לא לבסיס נתונים.  
8. הגנות: rate limit · deny autoforward loops · strip tracking noise · spam heuristics.  
9. Audit + התראת D על inbound חדש / כשל אימות.

## מה לא לממש מחדש
- לא לגעת ב־claim keys של Sprint A (`nexestate-inq-*`).  
- לא לשנות `notify-public-inquiry`.  
- לא להפעיל שליחה כללית.

## קריטריוני קבלה לשלב Dev
- [ ] Spec סופי + דיאגרמת שיוך  
- [ ] Local mock webhook suite  
- [ ] Migration branch-only  
- [ ] PR ממוקד · אין deploy prod  

## חסמים ל־Production
אישור DNS/MX · Secret חתימה · Edge deploy · מדיניות קבצים מצורפים.
