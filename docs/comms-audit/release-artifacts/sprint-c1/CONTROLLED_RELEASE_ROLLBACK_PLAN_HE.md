# Sprint C1 — תוכנית פרסום מבוקרת ו־Rollback

**סטטוס:** תיעוד בלבד · **אין לבצע** ללא אישור בעלים מפורש  
**יעד:** Supabase `ynpdtbgmbunntckqmcaf` · Production `https://www.nexestate.co` · Vercel `nexestate_v2`  
**PR:** #141 · Migration `20261230170000` · Edge `admin-reply-inquiry`

## 1) Preflight
1. אימות זהות פרויקט (ref / URL / Vercel) מול טבלת הבידוד.
2. וידוא שאין שינוי ב־`notify-public-inquiry`, Secrets, PR #118, Video Studio, Migration `62000`.
3. גיבוי נקודת שחזור: snapshot סכמה + רשימת Edge versions הנוכחית.

## 2) סדר פרסום (Backend לפני FE)
1. **Migration בלבד** `20261230170000_sprint_c1_support_outbound_replies.sql` על Production.
2. אימות RPC/RLS: `admin_*` ל־authenticated+admin; `claim_*`/`finalize_*` ל־service_role בלבד.
3. פריסת Edge **`admin-reply-inquiry`** (verify_jwt=true) — ללא שינוי Secrets.
4. Kill switch זמין: `SUPPORT_REPLY_SEND_DISABLED=true` (משבית שליחות בלי למחוק היסטוריה).
5. Smoke RO: templates list, create queued על פנייה סינתטית/בדיקה בלבד — **לא** ללקוחות אמיתיים.
6. רק לאחר Backend יציב: Merge FE + Vercel Production.

## 3) UAT מבוקר
- כתובת בדיקה ייעודית בלבד (לא לקוחות).
- תרחישים: ציבורי→מייל; רשום→שרשור; רשום→שרשור+מייל; uncertain חוסם Retry; Audit נרשם.
- אין Retry על פניות אמיתיות קיימות.

## 4) Rollback בטוח
| שכבה | פעולה | הערה |
|------|--------|------|
| שליחות | `SUPPORT_REPLY_SEND_DISABLED=true` | מיידי, ללא מחיקת היסטוריה |
| Edge | השבתת/הורדת `admin-reply-inquiry` או חזרה לגרסה קודמת (אין) | FE יציג כשל שליחה |
| FE | Revert deploy ל־HEAD לפני C1 | מרכז B נשאר |
| DB | **אין DROP** של `support_outbound_replies` / templates / audit | היסטוריה ו־Audit נשמרים |
| Sprint A/E | ללא שינוי | `notify-public-inquiry` / `admin-manage-user` ללא נגיעה |

## 5) קריטריון יציאה
READY FOR CONTROLLED RELEASE רק לאחר: QA מקומי PASS, CI/Preview PASS, Owner Ack ל־Migration+Edge, UAT כתובת בדיקה PASS.
