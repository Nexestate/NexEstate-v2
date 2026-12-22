# גיבוי — פעולות בעלים (ללא סודות במסמך)

יעד: Supabase `ynpdtbgmbunntckqmcaf` בלבד. אין להדביק סיסמאות או מחרוזות חיבור בצ'אט.

## מצב נוכחי (22.12.2026)
- `pg_dump` לא נמצא ב-PATH ולא זוהו מועמדים מקומיים.
- `supabase/.env.backup.local` חסר.
- הגיבוי `C:\Users\User\NexEstate-prod-backups\2026-12-18T06-33-15` כולל schema/data של public, תפקידים ו-MANIFEST. **אין בו אובייקטי Storage.** זה גיבוי חלקי.
- התיקייה `2026-12-20T08-05-51` אינה גיבוי מלא.

## מה הבעלים צריך לעשות ידנית
1. להתקין כלי PostgreSQL תואם לגרסת השרת (Postgres 17) כך ש-`pg_dump` ו-`pg_restore` יהיו זמינים, או לציין נתיב מלא.
2. להעתיק `supabase/.env.backup.local.example` אל `supabase/.env.backup.local` ולמלא את פרטי החיבור במחשב המקומי בלבד.
3. להריץ: `node scripts/backup/discover-backup-tools.mjs` ואז `node scripts/backup/check-pg-dump-env.mjs`.
4. להגדיר `BACKUP_PASSPHRASE` בסביבה המקומית בלבד, לא ב-Git.
5. אחרי dump: להצפין, לחשב SHA256, לעדכן MANIFEST, ולשחזר לסביבה מבודדת — לא לפרודקשן.

## פריטים שדורשים תהליך נפרד
- קבצי Storage (10 קובצי PDF ב-`ai-lease-imports` לפי מטא-נתונים בלבד).
- משתמשי Auth והגדרות MFA.
- Edge Function secrets והגדרות פריסה.
- הרשאות/GRANT שאינן תמיד ב-dump לוגי חלקי.

## RPO / RTO מוצעים לפיתוח פרטי
- RPO: 24 שעות אחרי שגיבוי מלא מוכח.
- RTO: 4 שעות לשחזור מבודד מאומת.
- עד אז: אין מיגרציות פרודקשן ואין שינוי נתונים עסקיים.

גיבוי חלקי אינו גיבוי מלא.
