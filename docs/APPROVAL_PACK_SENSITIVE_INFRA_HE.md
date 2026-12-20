# חבילת אישור — תשתית רגישה (מרוכזת)

**לא להחיל לפני:** גיבוי DB מאומת + manifest PASS + אימות שחזור מבודד.

פרויקט: `ynpdtbgmbunntckqmcaf` · `https://www.nexestate.co`

## סדר מומלץ

| # | נושא | קובץ held / ענף | בדיקות אחרי החלה |
|---|------|------------------|-------------------|
| 1 | Storage policies (ייבוא חוזים) | `supabase/migrations-held/20261219130000_storage_policy_helper_held.sql` | QA: העלאה עברית, הורדה, חשבון זר=403 |
| 2 | פורטל שוכרים — `auth.uid()` בלבד | `20261219140000_tenant_auth_uid_only_held.sql` | שני משתמשים, RPC ישיר, RLS |
| 3 | `ai_lease_import_jobs` + טיוטות שרת | held / wave עתידי | רענון דף, מניעת אובדן טיוטה |
| 4 | נספחים / גרסאות מסמך | סכימה עתידית | לא 29 חוזים פרוד ב-QA |
| 5 | העדפות משתמש + התראות שרת | SQL held notifications | dedupe, העדפות |

## מה **לא** מוחלים

- Migration **62000**
- הרחבת DML ישנה `20261219120000`
- PR #144 / #149 (C1/C2) ב-HOLD
- Video Studio production

## Rollback

- שחזור מ-`NexEstate-prod-backups\<stamp>` מאומת.
- תיעוד: `docs/comms-audit/PROD_ACTIVATION_ROLLBACK_HE.md`.

## אישור בעלים (טקסט מוצע)

«אושר גיבוי ב-<תאריך>, החלת מיגרציות 1–2 בפרוד, QA חשבון מבודד.»