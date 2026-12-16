# דוח סופי — חיזוק אבטחת תקשורת

## סיכום

שלושת ליקויי האבטחה תוקנו מקומית במיגרציה `20261229150000` + אינטגרציית אפליקציה. **אין push / deploy / SQL ייצור.**

## Terminal lifecycle

| גורם | טיפול |
|------|--------|
| «Waiting for terminal» אחרי משימות שהסתיימו | AwaitShell על runners שסיימו / webServer Playwright |
| Preview על `:4174` | נסגר אחרי E2E |
| Docker / local Supabase / Edge runtime | נשמרו |
| תהליכי בדיקה זמניים | הסתיימו (exit 0) — אין קריאות terminal ממתינות |

## מיגרציה

- קובץ: `supabase/migrations/20261229150000_comms_support_hardening.sql`
- SHA-256: `6FB2B059B720C778AE189E1D779050761DC5930EE42602E1630FD5A106971C2A`
- טיוטת מרץ בוטלה (`docs/comms-audit/proposed/`)

## תיקונים

1. חסימת UPDATE מועדף ללקוח + RPC `set_my_support_ticket_status` (סגירה/פתיחה מחדש).
2. ביטול INSERT ישיר להודעות; כתיבה רק דרך `append_support_ticket_message`.
3. RPC `admin_update_public_site_inquiry_status`.

## בדיקות מקומיות

| סוג | תוצאה |
|-----|--------|
| Audit script | 14/14 |
| E2E (hardening+inquiry+support) | 5/5 |
| Vitest | 6/6 |
| Typecheck | עבר |

## כלכלה

| מדד | ערך |
|-----|-----|
| Push | **0** |
| Preview מאומת | **0** |
| CI | לא הופעל |
| Deploy נדרש? | רק אחרי אישור: DB ואז Frontend |
| חיסכון CPU | E2E ממוקד במקום full suite; כיבוי Video Studio ב־localdb config לבדיקות שאינן וידאו |

## ייצור (readonly)

- Ledger עד `20261229145000`; INSERT מאומת על messages עדיין פתוח — יתוקן רק אחרי אישור החלת `20261229150000`.

חבילת שחרור: `RELEASE_PACKAGE_COMMS_HARDENING_HE.md`
