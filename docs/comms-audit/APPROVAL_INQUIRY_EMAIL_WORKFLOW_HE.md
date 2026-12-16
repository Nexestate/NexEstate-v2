# חבילת אישור — התראות מייל לפניות ציבוריות

**אין להחיל SQL / Edge / secrets בפרודקשן ללא אישור בעלים מפורש.**  
**אין מיזוג ל־Production Deployment ללא אישור.** · PR #118 לא נוגע · Video Studio OFF.

| רכיב | נתיב |
|------|------|
| מיגרציה | `supabase/migrations/20261229160000_public_inquiry_email_delivery.sql` |
| Edge | `supabase/functions/notify-public-inquiry/` |
| Frontend | טופס ציבורי (best-effort) + `/admin/support` (נסה מייל מחדש) |
| סודות קיימים (שרת) | `RESEND_API_KEY` ✓ · `RESEND_FROM_EMAIL` ✓ · `APP_URL` ✓ |
| סוד חסר | `PUBLIC_INQUIRY_NOTIFY_EMAIL` — **חובה להגדיר ידנית ע״י הבעלים** (כתובת התראת אדמין). אין להמציא כתובת. |

## 1) גישת אדמין (ללא שינוי תפקידים)

**אימות קריאה בלבד בפרודקשן (`ynpdtbgmbunntckqmcaf`):** קיים חשבון אחד עם תפקיד `admin` וחשבון אחד עם `broker`. לא שונו תפקידים ולא הוחלשו בדיקות הרשאה.

### הוראות לבעלים (עברית)

1. היכנסו ל־[https://nexestate.co/login](https://nexestate.co/login) עם **חשבון האדמין הקיים** (לא חשבון מתווך).
2. לאחר התחברות: תפריט אדמין → **«פניות ותמיכה»** או ישירות  
   `https://nexestate.co/admin/support`
3. אם מופיע **«אין הרשאה לעמוד זה»** — התחברתם עם חשבון שאינו `admin`/`superadmin`. התנתקו והתחברו מחדש עם חשבון האדמין. ההרשאות **אינן** משתנות אוטומטית.
4. ממסך מתווך (`/broker`) קישור «פניות ותמיכה» מוצג רק למשתמש אדמין (adminOnly); אחרת הגישה תציג מסך סירוב מפורש — לא הפניה שקטה לדשבורד.

## 2) אבטחת workflow מייל

| דרישה | מימוש |
|--------|--------|
| רק פנייה שנשמרה | Edge בודק קיום שורה ב־`public_site_inquiries`; אחרת 404 |
| נמענים ותבניות בשרת | `PUBLIC_INQUIRY_NOTIFY_EMAIL` + תבניות HTML ב־Edge; הלקוח שולח רק `inquiryId` (+ `retry` לאדמין) |
| אנונימי בלי פרטי פנייה | תגובה: סטטוסי משלוח + דגלי config בוליאניים בלבד — בלי שם/מייל/הודעה |
| claim אטומי ואידמפוטנטי | RPC `claim_public_inquiry_email_slot` עם `FOR UPDATE` + סטטוס `sending` |
| אין הצפת מיילים | אחרי `sent_to_provider` אין שליחה חוזרת; כפילות → `duplicate_suppressed` |
| סטטוסים עצמאיים | `visitor_email_status` / `admin_email_status` + finalize נפרד לכל ערוץ |
| retry מאובטח | `retry: true` דורש JWT של `admin`/`superadmin`; claim מ־failed/skipped/sending |
| שמירה ≠ מייל | `submit_public_site_inquiry` לא תלוי ב־Edge; כשל מייל לא מוחק שורה |
| אין מייל אוטומטי לרשומות קיימות | עמודות חדשות = NULL; קריאה ראשונית מוגבלת ל־15 דקות מגיל הפנייה; deploy לא שולח מיילים |

**Resend:** שימוש בקונפיגורציה הקיימת (`RESEND_API_KEY`, `RESEND_FROM_EMAIL`). אין חידוש/החלפת סודות ע״י Agent.

## 3) Checksums (lowercase — כפי שנדרש ב־guards)

לאחר קיבוע הקבצים ב־PR (לפני apply):

```powershell
# PowerShell 5.1 — checksum מיגרציה + Edge (lowercase)
$mig = Join-Path $PWD 'supabase\migrations\20261229160000_public_inquiry_email_delivery.sql'
$edge = Join-Path $PWD 'supabase\functions\notify-public-inquiry\index.ts'
(Get-FileHash -Algorithm SHA256 -LiteralPath $mig).Hash.ToLowerInvariant()
(Get-FileHash -Algorithm SHA256 -LiteralPath $edge).Hash.ToLowerInvariant()
```

| קובץ | SHA-256 (lowercase) |
|------|---------------------|
| מיגרציה `20261229160000_…sql` | `eb5a76fa7f3910158f6ddf80e1d1dd7dd47ff835c07d9af947d9b525b9832398` |
| Edge `notify-public-inquiry/index.ts` | `65ac1c55707d439c0f011253fbce1edfbe1551d4a0e3ff5819002b8add797acc` |

אם הקבצים ישתנו לפני merge — לחשב מחדש עם הפקודה למעלה.

## 4) סדר פריסה (DB → secrets → Edge → FE)

1. **מיגרציית DB** `20261229160000` (עם ack + approval token — lowercase SHA).
2. **Secret** `PUBLIC_INQUIRY_NOTIFY_EMAIL` (ידני ע״י בעלים; ערך לא בלוגים).
3. **Deploy Edge** `notify-public-inquiry` (רק לאחר אישור; לא בסיבוב זה).
4. **Frontend** (Vercel Preview עכשיו; Production רק לאחר אישור מיזוג).

תאימות: Frontend קורא ל־notify best-effort גם אם Edge/עמודות עדיין חסרים — הפנייה נשמרת והודעת UI נשארת «נשמרה». לאחר מיגרציה, עמודות הסטטוס מופיעות ב־`/admin/support`.

## 5) Rollback

- לכבות/להסיר את Edge `notify-public-inquiry` — הטפסים ממשיכים לשמור פניות.
- עמודות הסטטוס יכולות להישאר (לא מזיקות).
- אין צורך ב־rollback של מיגרציית 20261229150000.

## 6) אימות קריאה בלבד לאחר פריסה (בלי מיילים אמיתיים / בלי רשומות בדיקה)

```powershell
# דוגמה — סקריפטים קיימים / MCP: ספירת סטטוסים בלי PII
# SELECT visitor_email_status, admin_email_status, count(*) FROM public_site_inquiries GROUP BY 1,2;
```

ודאו: אין קפיצה ב־`sent_to_provider` על רשומות ישנות מיד אחרי deploy ללא שליחת טופס חדש.

## 7) החלטות בעלים נדרשות

| # | החלטה | מצב |
|---|--------|-----|
| A | לאשר Preview + בדיקת UI | ממתין |
| B | להגדיר `PUBLIC_INQUIRY_NOTIFY_EMAIL` | חסר |
| C | לאשר apply מיגרציה + deploy Edge | ממתין |
| D | לאשר מיזוג PR → Production FE | ממתין — **עצירה לפני מיזוג** |
