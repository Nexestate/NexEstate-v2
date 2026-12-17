# Sprint C1 — תוכנית פרסום מבוקרת ו־Rollback

**סטטוס:** תיעוד בלבד · **אין לבצע** ללא אישור בעלים מפורש  
**יעד:** Supabase `ynpdtbgmbunntckqmcaf` · Production `https://www.nexestate.co` · Vercel `nexestate_v2`  
**PR:** #141  
**Migrations:** `20261230170000` + `20261230171000`  
**Edge:** `admin-reply-inquiry`

## עקרון בטיחות
אין חלון שבו ניתן לשלוח מיילים אמיתיים לפני השלמת הבדיקות ואישור נפרד להפעלת שליחה.

## סדר שחרור מדויק

### 1) אימות גיבוי ונקודת שחזור
- Snapshot / backup של Production DB.
- תיעוד גרסאות Edge נוכחיות (`notify-public-inquiry` v3, `admin-manage-user` v1).
- אימות זהות פרויקט מול טבלת הבידוד.

### 2) Migration החדשה בלבד
- החלת `20261230170000` ואז `20261230171000` בלבד.
- אין `62000`, אין Secrets, אין שינוי `notify-public-inquiry`.

### 3) בדיקות RPC ו־RLS (Production RO/smoke מבוקר)
- `admin_*` — authenticated + `is_admin()` בלבד.
- `claim_*` / `finalize_*` — `service_role` בלבד.
- אין EXECUTE ל־anon; RLS על templates/replies/attempts/flags.

### 4) Edge החדש עם שליחה מושבתת כברירת מחדל
- Migration `20261230171000` זורעת `support_reply_send_disabled = 'true'` (fail-closed).
- Deploy `admin-reply-inquiry` עם **`SUPPORT_REPLY_SEND_DISABLED=true`** (הגנה כפולה).
- אם הדגל חסר / שגיאת קריאה — Edge חוסם שליחה (fail-closed).
- בשלב זה כל קריאת שליחה מחזירה 503 — אין Resend אמיתי.

### 5) בדיקות קריאה והרשאות
- Admin/Owner מורשים ל־RPC יצירה/רשימה.
- Broker/Buyer/Anon/JWT לא תקין/מנהל חסום — חסומים.
- Kill switch פעיל מאומת ב־HTTP.

### 6) Merge ו־Vercel Production
- Merge PR #141 רק אחרי שלבים 1–5.
- FE עולה עם Backend מושבת־שליחה (כפתורי שליחה ייכשלו בבטחה).

### 7) UAT עם פנייה סינתטית — אישור נפרד להפעלת שליחה
- רק לאחר אישור מפורש נוסף:
  1. `SUPPORT_REPLY_SEND_DISABLED=false` (env)
  2. flag DB → `false`
- UAT לכתובת בדיקה ייעודית בלבד (לא לקוחות).
- אין Retry על פניות אמיתיות קיימות.

### 8) בדיקות סופיות ו־Rollback בטוח
- Audit + attempts log.
- סטטוסים אנושיים (לא «נמסר ללקוח»).
- Rollback: החזרת kill switch ל־true מיד; אין DROP של היסטוריה/Audit; FE revert אם נדרש; A/E ללא נגיעה.

## Rollback מהיר
| שכבה | פעולה |
|------|--------|
| שליחות | `SUPPORT_REPLY_SEND_DISABLED=true` + flag DB `true` |
| Edge | השבתת פונקציה / השארת kill switch |
| FE | Revert deploy |
| DB | **אין מחיקת** `support_outbound_replies` / attempts / audit |
