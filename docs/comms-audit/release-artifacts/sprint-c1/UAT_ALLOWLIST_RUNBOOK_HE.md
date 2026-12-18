# C1 UAT — Allowlist Runbook (לא לפרוס ללא אישור)

**פרויקט:** `ynpdtbgmbunntckqmcaf` · Edge `admin-reply-inquiry`  
**מצב נוכחי:** Kill Switch = `support_reply_send_disabled=true` · שליחה כללית כבויה  
**SQL:** `supabase/migrations-held/20261230173000_sprint_c1_uat_allowlist_flags.sql` — לא בתיקיית המיגרציות הפעילות.

## מנגנון
1. Kill Switch חייב להיות פתוח (`false`) **ורק אז** נבדק Allowlist.
2. Allowlist מגיע **רק** משרת:
   - Secret/env: `SUPPORT_REPLY_UAT_ALLOWLIST=<email>` **או**
   - DB: `support_runtime_flags.support_reply_uat_recipient_allowlist`
3. תקציב ברירת מחדל: `support_reply_uat_max_sends=1` (שליחה מוצלחת אחת ל־Resend/mock).
4. Fail-closed: חסר / ריק / שגיאת DB / נמען לא ברשימה / תקציב מנוצל → **אין שליחה**.
5. הלקוח אינו יכול להעביר כתובת allowlist בבקשה.

## רצף UAT מאושר (לאחר כתובת + אישור Deploy)
1. פרוס Edge המעודכן (PR Allowlist) — **רק באישור**.
2. הגדר Allowlist לכתובת הבדיקה (env או DB) — **רק באישור**.
3. צור פנייה סינתטית עם `email` = כתובת הבדיקה בלבד.
4. צור outbound reply דרך Admin UI / RPC.
5. פתח Kill Switch ל־`false` **רק לרגע הבדיקה**.
6. שלח פעם אחת · אמת Resend + `support_outbound_replies` + `support_reply_provider_attempts` + Audit.
7. **מיד** החזר `support_reply_send_disabled=true` (גם בכשל).
8. נקה/רוקן Allowlist אחרי UAT.

## מגבלות
- אין שליחה ללקוחות אמיתיים.
- אין שינוי Secrets ללא אישור.
- אין Production Migration/Edge Deploy ללא אישור.
