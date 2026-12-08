# Supabase מקומי — NexEstate (לא פרודקשן)

## דרישות

- Docker Desktop **פוען** (בסבב 2026-12-08: `supabase start` נכשל — daemon לא זמין).
- Supabase CLI 3.x (`npx supabase --version`).
- **אל** תריץ `supabase db push --linked` או `migration repair` על `ynpdtbgmbunntckqmcaf`.

## אתחול

```powershell
cd C:\Users\User\NexEstate-v2
# ודא: project_id ב-config.toml הוא nexestate-v2 (מקומי), לא ref פרוד
npx supabase start
```

מיגרציות ש **כן** יוחלו אוטומטית (מ-`supabase/migrations/` בלבד):

- `20261010120000_support_and_import_batches.sql`
- `20261017130000_tenant_document_files.sql`

מיגרציות אבטחה/שיווק: **ידני** מ-`supabase/draft/sql/` אחרי `start`.

## בדיקות אבטחה ממוקדות (אחרי start)

```powershell
$npx supabase status -o json  # העתק DB URL מקומי
psql <local-url> -f supabase/draft/sql/20261205120000_profiles_role_guard.sql
psql <local-url> -f supabase/draft/tests/profile_role_escalation.sql
```

סכימת בסיס מלאה לפרוד **אינה** משוכפלת — בדיקות מקומיות מכסות רק טבלאות קיימות במיגרציות + seed סינתטי שתוסיף.