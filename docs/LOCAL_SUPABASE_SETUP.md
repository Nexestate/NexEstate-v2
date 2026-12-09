# Supabase מקומי — NexEstate (לא פרודקשן)

## דרישות

- Docker Desktop **פועל**.
- אם פורט 54322 תפוס (למשל Insytix מקומי) — NexEstate משתמש ב-**54421–54427** (`config.toml`).
- Supabase CLI 3.x (`npx supabase --version`).
- **אל** תריץ `supabase db push --linked` או `migration repair` על `ynpdtbgmbunntckqmcaf`.

## אתחול (8 בדצמבר — אומת)

```powershell
cd C:\Users\User\NexEstate-v2
# project_id = nexestate-v2 · פורטים 54421–54427 (Insytix נשאר על 54321)
npx supabase start
```

**חשוב:** המיגרציות ב-repo תלויות ב-`schema.sql`. אם `start` נכשל על `profiles does not exist`:

1. העבר זמנית את `supabase/migrations/*.sql` לתיקייה אחרת.
2. `npx supabase start`
3. טען בסיס: `Get-Content schema.sql -Raw | docker exec -i supabase_db_nexestate-v2 psql -U postgres -d postgres`
4. הרץ שוב את `schema.sql` (idempotent), אז המיגרציות + `supabase/draft/sql/*.sql` באותה שיטה.

**כתובות מקומיות:** API `http://127.0.0.1:54421` · DB `127.0.0.1:54422` · Studio `http://127.0.0.1:54423` · Mailpit `http://127.0.0.1:54424`

מיגרציות repo (אחרי schema):

- `20261010120000_support_and_import_batches.sql`
- `20261017130000_tenant_document_files.sql`

טיוטות אבטחה (ידני, מקומי בלבד):

- `supabase/draft/sql/20261205120000_profiles_role_guard.sql` — **אומת:** עדכון role ל-admin נחסם
- `supabase/draft/sql/20261205150000_notify_share_delivery_guard.sql`
- בדיקה: `scripts/local-p0-seed-and-role-test.sql`

## בדיקות אבטחה ממוקדות (אחרי start)

```powershell
$npx supabase status -o json  # העתק DB URL מקומי
psql <local-url> -f supabase/draft/sql/20261205120000_profiles_role_guard.sql
psql <local-url> -f supabase/draft/tests/profile_role_escalation.sql
```

סכימת בסיס מלאה לפרוד **אינה** משוכפלת — בדיקות מקומיות מכסות רק טבלאות קיימות במיגרציות + seed סינתטי שתוסיף.

## אינטגרציה מלאה PR #34–#37 (Auth API אמיתי)

```powershell
npx supabase start
# Edge מקומי (נדרש ל-PR #35 — קוד מענף security/pr3-notify-share-ready בעץ הפונקציות, או functions serve אחרי checkout זמני)
npx supabase functions serve --no-verify-jwt
# בסקריפט על ענף security/pr7-profile-role-guard-ready:
node scripts/local-stack-integration.mjs
```

תוצאה מצופה: **15/15 PASS** — תווית **LOCAL TESTED** בלבד. ראו `docs/LOCAL_STACK_INTEGRATION_RESULTS_DEC2026.md` על ענף PR #34.