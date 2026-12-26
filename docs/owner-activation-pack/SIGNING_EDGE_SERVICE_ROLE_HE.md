# הרשאות service_role לפונקציות Edge — חתימה

פרויקט: `ynpdtbgmbunntckqmcaf`. קריאה בלבד עד אישור Apply.

## תוצאות פרודקשן (2026-12-26)

| בדיקה | ערך |
|--------|-----|
| public_usage | true |
| pgcrypto_ready | true |
| links_read / links_update / links_insert | false |
| property_lookup | false |
| profile_lookup | false |
| storage_access | true |
| column_acl על signing_links | NULL |
| דלי signed-contracts | חסר |

`has_table_privilege(...,'SELECT,INSERT,UPDATE')` **אינו** תקף ב-PostgreSQL — בודקים כל הרשאה בנפרד (`signing-edge-access-readonly.sql`).

## חמש פונקציות Edge — נתיבי גישה (service_role)

| פונקציה | signing_links | properties | profiles | storage signed-contracts |
|---------|---------------|------------|----------|---------------------------|
| get-signing-link | SELECT *; אין INSERT | SELECT title, address | — | createSignedUrl (אחרי דלי) |
| complete-signing | SELECT *; UPDATE | SELECT title, address | SELECT email, full_name | upload + update pdf_url |
| generate-agreement-pdf | SELECT * | — | — | upload (upsert רק preview) |
| send-signing-link | SELECT עמודות; UPDATE status | — | SELECT role (שגיאת מייל) | — |
| send-signed-copy | SELECT *; UPDATE hidden_details | — | SELECT email, full_name | createSignedUrl |

אין הרחבת anon/authenticated. מסנן ניהול (mayManageSigningLink) רץ עם JWT משתמש + RPC.

## סדר הפעלה (חתימה בלבד)

1. `sql/signing-security-apply.sql` — אישור חתימה.
2. `sql/signing-edge-service-grants-preflight.sql` — קריאה.
3. `sql/signing-edge-service-grants-apply.sql` — אישור נפרד למענקים.
4. `sql/signing-edge-service-grants-verify.sql` — כל true חוץ מ-links_insert_must_be_false.
5. דלי `signed-contracts` ב-UI + `signed-contracts-verify.sql`.
6. פרסום Edge (5 פונקציות) + Resend ב-Secrets.

Rollback מענקים: `signing-edge-service-grants-rollback.sql`.

## ייבוא חוזים

**לא תלוי** בחבילת החתימה, בדלי signed-contracts, ב-Edge חתימה או ב-Resend.  
**תלוי** ב-Stage 2+3+3b (כבר הוחל), ובשלב 4 לשמירה: `stage4-persist-enable-server-gate.sql` + `VITE_ENABLE_AI_LEASE_PERSIST`.  
חילוץ ותצוגה מקדימה זמינים **לפני** שלב 4 (ללא כתיבה לשרת).

ראו `LEASE_IMPORT_FAST_PATH_HE.md`.