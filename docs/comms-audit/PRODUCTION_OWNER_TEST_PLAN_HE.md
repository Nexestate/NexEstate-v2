# תוכנית בדיקות ייצור — דורשת אישור בעלים נפרד

**סטטוס:** לא לביצוע. אין שליחת מיילים אמיתיים, אין פניות ייצור, אין חתימה על הסכמים קיימים, ואין שינוי רשומות עסקיות — עד אישור מפורש.

**תלות:** מומלץ להחיל קודם את `20261229150000_comms_support_hardening` (אישור DB נפרד) לפני בדיקות פנייה/תמיכה בייצור.

**יעד:** `ynpdtbgmbunntckqmcaf` · `https://nexestate.co` · Vercel `nexestate_v2`

## א. בדיקות קריאה בלבד (מותרות ללא כתיבה)

1. וידוא ש־`public_site_inquiries` / `support_tickets` / `support_ticket_messages` קיימים ב־ledger (בדיקת קיום בלבד).
2. ספירת פניות ציבוריות לפי `status` (readonly SQL / verify script).
3. בדיקת גרסאות Edge: `send-signing-link`, `complete-signing`, `send-signed-copy`, `send-email`.
4. מדגם אדמין: צפייה בפניות תמיכה קיימות **ללא** שינוי סטטוס/הודעות.

## ב. מייל חיצוני מבוקר (רק אחרי אישור + כתובות בעלים)

ראו גם: `docs/a5/EXTERNAL_EMAIL_TEST_PROPOSAL.md`

| שלב | פעולה | ראיות נדרשות |
|-----|--------|---------------|
| 1 | יצירת הסכם סינתטי חדש (לא לקוח אמיתי) | מזהה `signing_links` |
| 2 | שליחת הזמנת חתימה לתיבת בעלים | Resend message id + צילום תיבה |
| 3 | פתיחת `/sign/:token` והשלמת חתימה | סטטוס `signed` + `pdf_url` |
| 4 | בדיקת עותק חתום לשני הצדדים | message ids + צילומי תיבה |
| 5 | הבחנה: קבלת ספק ≠ מסירה לתיבה ≠ פתיחה | לא לדווח «נשלח בהצלחה» בלי ראיה |

## ג. פנייה ציבורית מבוקרת (רק אחרי אישור)

1. שליחת פנייה אחת מ־`/contact` עם `source_path` ייעודי (למשל `?uat=owner-comms`).
2. אימות הופעה ב־`/admin/support` עם ייחוס מקור.
3. **אין** שליחת ספאם / עומס rate-limit על ייצור.

## ד. שערי עצירה

- Video Studio כבוי.
- PR #118 ללא נגיעה.
- אין שינוי Environment Variables / Build Machine / Ignored Build Step.
- אין merge/deploy ללא אישור מפורש נוסף.
