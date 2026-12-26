# סדר הפעלת חתימה (ללא הרצה עד אישור)

פרויקט: `ynpdtbgmbunntckqmcaf`. כל שלב עם אימות. **לא חוסם ייבוא חוזים.**

## שלב 0 — קריאה

הדבקה אחת: תוכן `sql/signing-owner-readonly-bundle.sql` (שתי תוצאות).

## שלב 1 — הגנת חתימה

קובץ מלא: `sql/signing-security-apply.sql` (413 שורות — העתיקו מהמאגר, לא מריצים חלקית).

צפוי: `guards_ok=true`, `bucket_ready=false`, `legacy_denied=true`.

Rollback: `signing-security-rollback.sql` (אישור חירום).

## שלב 2 — מענקי service_role ל-Edge

1. `sql/signing-edge-service-grants-preflight.sql` — קריאה.
2. `sql/signing-edge-service-grants-apply.sql` — Apply.
3. `sql/signing-edge-service-grants-verify.sql` — הכל true חוץ `links_insert_must_be_false`.

Rollback מענקים בלבד: `sql/signing-edge-service-grants-rollback.sql` (מסיר רק את שלושת המענקים של שלב 2).

## שלב 3 — דלי

Storage UI: `signed-contracts` פרטי, PDF בלבד, 10 MiB.

`sql/signed-contracts-verify.sql` — שלושה true.

## שלב 4 — Edge

פרסום: `generate-agreement-pdf`, `send-signed-copy`, `send-signing-link` (JWT); `get-signing-link`, `complete-signing` (אימות טוקן בפונקציה).

Secrets: `SUPABASE_*`, `RESEND_*`, `APP_URL=https://www.nexestate.co`.

## שחזור PDF היסטורי

רק אחרי `signing-recovery-check.sql` כולו true — אישור נפרד.