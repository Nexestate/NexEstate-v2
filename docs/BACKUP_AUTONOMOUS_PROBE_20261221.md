# בדיקת גיבוי אוטונומית — 21.12.2026

יעד: `ynpdtbgmbunntckqmcaf` בלבד. לא בוצע גיבוי מלא — חסרים כלים ומשתני סביבה מקומיים.

## מה נבדק במכונה זו

| פריט | תוצאה |
|------|--------|
| `pg_dump` | **לא נמצא** ב-PATH (`node scripts/backup/check-pg-dump-env.mjs`) |
| `NEXESTATE_DATABASE_URL` / `.env.backup.local` | **חסר** |
| כלי גיבוי בסקריפטים | קיימים תחת `scripts/backup/` (לוגי מלא, אימות, Storage סינתטי, הצפנה) |

## מה הבעלים צריך לעשות (ממשק Supabase, בלי לשלוח סיסמאות בצ'אט)

1. **Dashboard** → הפרויקט `ynpdtbgmbunntckqmcaf` → **Project Settings** → **Database**.
2. העתק **Connection string** → מצב **URI** → **Direct** (פורט **5432**, לא pooler).
3. צור בקשת קובץ מקומי `.env.backup.local` (לא ב-Git) בשורה אחת:  
   `NEXESTATE_DATABASE_URL=postgresql://postgres.[ref]:[PASSWORD]@db.ynpdtbgmbunntckqmcaf.supabase.co:5432/postgres`
4. התקן **PostgreSQL client** (למשל `winget install PostgreSQL.PostgreSQL`), פתח טרמינל חדש, ואז מהשורש של הריפו:  
   `node scripts/backup/run-full-logical-backup.mjs`  
   `node scripts/backup/verify-backup-bundle.mjs <תיקיית_פלט>`
5. להצפנה: הגדר `BACKUP_PASSPHRASE` לפי `docs/BACKUP_OWNER_ACTIONS_HE.md`.
6. אחרי גיבוי מאומת — אישור בכתב להחלת `20261219130000` (ראה `docs/APPROVAL_PACK_P0_BACKUP_STORAGE_TENANT_HE.md`).

## Storage בפרוד (קריאה בלבד, אומת 21.12)

`object/list` על `broker-public-media` ו-`ai-lease-imports` מחזיר `permission denied for table broker_public_profiles` — תיקון ממתין לאחר גיבוי.