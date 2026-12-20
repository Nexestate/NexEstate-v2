# גיבוי ושחזור NexEstate — היקף מלא ומגבלות

פרויקט: **`ynpdtbgmbunntckqmcaf`** בלבד.

## מה נכלל בגיבוי לוגי מלא (pg_dump)

| רכיב | קובץ | הערות |
|------|------|--------|
| תפקידים / grants | `roles.sql` | `--role-only` |
| סכימה + פונקציות + RLS + טריגרים | `schema-public-auth-storage.sql` | `public`, `auth`, `storage` |
| נתוני public | `data-public.sql` | כולל חוזים, שוכרים, נכסים |
| משתמשי Auth | `data-auth-users-identities.sql` | **רגיש** — הצפנה חובה |
| מטא-דאטה Storage | `data-storage-metadata.sql` | buckets + objects **ללא קבצים** |
| גרסת Postgres | `postgres-version.txt` | להשוואת pg_dump |
| Extensions | `extensions.txt` | |
| ספירת מדיניות RLS | `rls-policy-count.txt` | עקיף |
| ספירת חוזים | `public-lease-count.txt` | לאחר שחזור: השוו ל-29 בפרוד |

## מה **לא** נכלל (חובה לתעד בנפרד)

- קבצי Storage בפועל (PDF וכו').
- קוד Edge Functions בפריסה (רק רשימה ב-`edge-functions-list.txt` מ-CLI).
- סודות Dashboard (JWT, service role, SMTP, OAuth).
- הגדרות פרויקט (Auth providers, redirect URLs).
- Realtime / Cron שאינם ב-DB.

## חיבור PostgreSQL — Direct בלבד ל-pg_dump

**נכון (Direct):**
`postgresql://postgres.[ref]:[PASSWORD]@db.[ref].supabase.co:5432/postgres`

**לא לשימוש ב-pg_dump:**
Session pooler `:6543` או host עם `pooler` — הסקריפט ייכשל בכוונה.

העתיקו ל-`supabase/.env.backup.local` (ב-`.gitignore`).

## התקנת כלים (Windows)

```powershell
winget install PostgreSQL.PostgreSQL
# טרמינל חדש:
pg_dump --version
psql --version
```

השוו גרסת `pg_dump` לשורת `postgres-version.txt` מהשרת (Major זהה — מומלץ).

## הרצה

```powershell
cd C:\Users\User\nx-product-completion
node scripts/backup/check-pg-dump-env.mjs
node scripts/backup/run-full-logical-backup.mjs
node scripts/backup/verify-backup-bundle.mjs <שם-תיקייה>
```

הצפנה מקומית:

```powershell
$env:BACKUP_PASSPHRASE = '<מכספת>'
node scripts/production-backup-encrypt-local.mjs <שם-תיקייה>
```

## שחזור מבודד (חובה לפני אישור P0)

1. פרויקט Supabase **חדש** או Postgres מקומי.
2. `roles.sql` → `schema` → `data-public` → `data-auth` → `data-storage-metadata`.
3. בדיקות: extensions, `SELECT count(*) FROM public.leases`, דגימת RLS, התחברות משתמש בדיקה.
4. **אין** שחזור על פרודקשן `ynpdtbgmbunntckqmcaf` כניסיון ראשון.

## הגדרה כ"גיבוי מלא"

רק לאחר: manifest + SHA-256 + שחזור מבודד מאומת + אימות חוזים והרשאות + תיעוד מגבלות Storage/Edge.