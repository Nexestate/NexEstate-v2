# מסלול נפרד — העברת מיילים ל-Gmail מרכזי (ללא חסימת PR #245)

## מצב קיים (קוד, ללא סודות)

| רכיב | מיקום | הערה |
|------|--------|------|
| שליחה דרך Resend | `supabase/functions/_shared/resend.ts` | `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, ברירת מחדל `onboarding@resend.dev` |
| שולח אוטומטי יעד | `noreply@nexestate.co` | כבר בשימוש לטרנזקציוני (חתימה, התראות — לפי פונקציות Edge) |
| Webhooks Resend | לא מיושם במאגר ל-inbound | יש לבדוק בלוח Resend אם Inbound מופעל לדומיין |

**Resend:** אין מוצר «העבר הכל ל-Gmail» בלחיצה אחת. אפשרויות:

1. **Inbound Resend + Webhook** (פיתוח נשלט): MX של תת-דומיין או כתובות `info@` → Resend מקבל → webhook ל-Edge Function → שליחה ל-`nexuservice@gmail.com` (Resend שוב או Gmail API). דורש אימות חתימת webhook (`svix` / Resend signing secret), dedupe לפי `message-id`, מניעת לולאות (לא להעביר מיילים מ-`noreply@`).
2. **Google Workspace / העברת Gmail** (תפעולי, ללא קוד): `info@nexestate.co` ו-`info@nexus-consult.co.il` → העברה ל-`nexuservice@gmail.com`. תשובה «Send mail as» מ-Gmail עם כתובת העסקית כ-From/Reply-To.
3. **שילוב:** שליחה יוצאת נשארת Resend (`noreply@` / `info@` מאומתים בדומיין); נכנס — Workspace או Inbound webhook.

## יעד עסקי

- כל מייל חיצוני ל-`info@nexestate.co` / `info@nexus-consult.co.il` → תיבה `nexuservice@gmail.com`.
- מענה מהגימייל **בשם** הכתובת שאליה נכתב (Reply-To / Send as).
- קבצים מצורפים נשמרים בנתיב מאובטח (Storage) — מחוץ לסקופ #245.

## מה **לא** לעשות בלי אישור בעלים

- שינוי רשומות MX/SPF/DKIM ב-DNS.
- רוטציה או commit של `RESEND_API_KEY` / סודות Supabase SMTP.
- שילוב עם מסלול חתימה #243.

## צעדים ידניים מוצעים (שלב א')

1. בלוח Resend: אמת דומיינים `nexestate.co`, `nexus-consult.co.il`; רשימת From מאושרים כולל `noreply@nexestate.co` ו-`info@`.
2. ב-Google Account `nexuservice@gmail.com`: הגדר «העברה» מכתובות info (אם המיילים מגיעים דרך Workspace או alias).
3. הגדר «שלח בדואר בשם» ל-`info@nexestate.co` (SMTP של Resend או Gmail אם מאושר).
4. אם בוחרים Inbound Resend: פתח webhook URL ב-Edge (פונקציה חדשה, לא בפרוד עד אישור), אמת חתימה, שלח העתק ל-Gmail.

## פיתוח עתידי (שלב ב — PR נפרד)

- `receive-inbound-email` Edge: verify signature, dedupe, forward, שמירת attachments.
- טבלת `inbound_email_log` (idempotency).
- אין הפעלה בפרוד עד אישור DNS + webhook secret.