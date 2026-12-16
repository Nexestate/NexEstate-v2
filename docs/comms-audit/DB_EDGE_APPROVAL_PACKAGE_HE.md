# חבילת אישור — מיגרציית DB (תקשורת) — מעודכן

**אין להחיל על ייצור ללא אישור בעלים מפורש.**

| שדה | ערך |
|-----|-----|
| יעד | `ynpdtbgmbunntckqmcaf` · Nexestate's Project |
| קובץ | `supabase/migrations/20261229150000_comms_support_hardening.sql` |
| SHA-256 | `6FB2B059B720C778AE189E1D779050761DC5930EE42602E1630FD5A106971C2A` |
| Edge | אין שינוי Edge בחבילה זו |
| עלות | ללא שירותים בתשלום |

## מה התיקון פותר

1. בעל פנייה לא יכול לעדכן `status`/`admin_notes` ב־UPDATE ישיר.
2. אין INSERT ישיר ל־`support_ticket_messages` (כולל אדמין) — רק RPC.
3. סגירה/פתיחה מחדש מורשית ללקוח דרך `set_my_support_ticket_status`.
4. `admin_update_public_site_inquiry_status` לאדמין בלבד.

## אימות ייצור (readonly שבוצע)

- Ledger כולל `20261229145000` (support messages).
- `auth_insert=true` על messages **עדיין בייצור** — זה הממצא שחבילה זו מתקנת.
- `admin_update_public_site_inquiry_status` **חסר** בייצור עד החלת המיגרציה.

## אחרי אישור

ראו סדר פריסה ב־`RELEASE_PACKAGE_COMMS_HARDENING_HE.md`.
