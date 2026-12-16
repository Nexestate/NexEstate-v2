# חבילת שחרור — חיזוק אבטחת תקשורת

**סטטוס:** מוכן לאישור בעלים · **לא הוחל בייצור · לא נדחף · אין Edge deploy**

| שדה | ערך |
|-----|-----|
| יעד DB | `ynpdtbgmbunntckqmcaf` · Nexestate's Project |
| מיגרציה | `supabase/migrations/20261229150000_comms_support_hardening.sql` |
| SHA-256 | `6FB2B059B720C778AE189E1D779050761DC5930EE42602E1630FD5A106971C2A` |
| גודל | 8474 בתים |
| אחרי | `20261229145000` (support_ticket_messages) — מאומת בקריאה בייצור |
| Frontend | תיקוני UI/שירותים באותו PR (אחרי DB) |

## סדר פריסה נדרש

1. **אישור בעלים** למיגרציית DB בלבד (ללא Edge / env).
2. החלת `20261229150000` על ייצור (כלי בעלים / production-apply מאושר).
3. אימות readonly: grants ללא INSERT על `support_ticket_messages`; קיום `set_my_support_ticket_status` + `admin_update_public_site_inquiry_status`.
4. **אחר כך** merge/deploy של Frontend (תלוי ב־RPC החדשים).
5. בדיקות מייל/פנייה מבוקרות — רק לפי `PRODUCTION_OWNER_TEST_PLAN_HE.md` באישור נפרד.

## תאימות נתונים קיימים

- אין ALTER לטבלאות/עמודות; אין מחיקת שורות.
- RLS/RPC בלבד — רשומות `support_tickets` / messages / inquiries נשמרות.
- התראות ישנות עם `link=/broker/settings` נשארות; חדשות מקבלות `?tab=support` (וגם תיקון push בצד לקוח).

## תאימות Frontend מותקן בין DB ל־Deploy

- האפליקציה בפרודקשן **נשארת תקינה** אחרי המיגרציה: יצירת טיקט, RPC תשובות, אדמין UPDATE — ללא תלות ב־RPC חדשים.
- פער זמני: `INSERT` ישיר להודעות ו־`UPDATE` לקוח לשדות מועדפים נחסמים; הקוד המותקן לא משתמש בהם.
- **אין** לפרוס Frontend לפני DB (כפתורי סגירה/סטטוס פניות דורשים את ה־RPC).
- הוראות בעלים מפורטות: `OWNER_APPROVAL_COMMS_HARDENING_HE.md`.

## Rollback

1. לשחזר מדיניות INSERT למשתמשים מאומתים + מדיניות UPDATE לבעלים (מתוך `20261229145000` / `20261010120000`) — **רק אם נדרש**.
2. `DROP FUNCTION` ל־`set_my_support_ticket_status` ו־`admin_update_public_site_inquiry_status`.
3. `DROP TRIGGER trg_support_tickets_owner_update_guard`.
4. להחזיר `append_support_ticket_message` לגרסת `20261229145000`.
5. Frontend ישן ימשיך לעבוד חלקית (ללא כפתורי סטטוס חדשים); Frontend חדש **דורש** את ה־RPC.

## אישורים נפרדים

| נושא | נדרש? |
|------|--------|
| מיגרציית DB | כן |
| Deploy Frontend | כן (אחרי DB) |
| Edge Functions | לא בחבילה זו |
| מייל חיצוני / פנייה בייצור | כן — תוכנית נפרדת |
| שינוי env / Build Machine | אסור |

## תוצאות בדיקה מקומיות

| בדיקה | תוצאה |
|--------|--------|
| `node scripts/local-comms-acceptance-audit.mjs` | 14/14 PASS |
| E2E hardening + inquiry + support | 5/5 PASS |
| Vitest | 6/6 PASS |
| Typecheck | PASS |

## Terminal lifecycle

- סיבת «Waiting for terminal»: פקודות background/`AwaitShell` על runners שהסתיימו, או webServer של Playwright שנשאר על פורט 4174.
- בפעולה זו: בדיקות סופיות וסופיות בלבד; preview על 4174 נסגר; Docker / local Supabase / Edge runtime נשמרו.
