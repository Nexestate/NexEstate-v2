# גיבוי — פעולות בעלים (ללא סודות במסמך)

יעד: Supabase `ynpdtbgmbunntckqmcaf` בלבד. אין להדביק סיסמאות או מחרוזות חיבור בצ'אט.

## מצב נוכחי (23.12.2026, אחרי #219)
- הקובץ `supabase/.env.backup.local` עדיין חסר. בלי הקובץ אין גיבוי פרוד מלא חדש.
- אין לאפס סיסמת מסד ואין להדביק סוד בצ'אט.

## מצב קודם באותו יום
- `pg_dump` 17 זמין דרך Docker `postgres:17`. אין צורך בהתקנת PostgreSQL מקומית.
- `supabase/.env.backup.local` עדיין חסר. לא נמצאו פרטי חיבור מאושרים בסביבת הפרויקט או בארכיון.
- Direct connection של הפרויקט הוא IPv6 בלבד. Docker בסביבה זו לא מצליח להגיע אליו.
- Session pooler `aws-0-eu-central-1.pooler.supabase.com:5432` זמין ב-IPv4 מתוך Docker, ומזהה את משתמש הפרויקט. זו חלופת הגיבוי המאושרת כש-Direct חסום.
- Transaction pooler בפורט `6543` נשאר חסום לגיבוי.
- הגיבוי `C:\Users\User\NexEstate-prod-backups\2026-12-18T06-33-15` חלקי: schema/data של public, בלי אובייקטי Storage.

## מה לעשות במחשב המקומי
1. לפתוח [Supabase Dashboard](https://supabase.com/dashboard/project/ynpdtbgmbunntckqmcaf) → **Project Settings** → **Database**.
2. להעתיק את סיסמת מסד הנתונים. אם אינה ידועה: **Reset database password** באותו מסך, רק אחרי אישור. לא לשלוח את הסיסמה בצ'אט.
3. באותו מסך, תחת **Connection string**, לבחור **URI**.
   - אם Docker יצליח ב-Direct: מארח `db.ynpdtbgmbunntckqmcaf.supabase.co` ופורט `5432`.
   - אחרת: **Session pooler**, מארח `aws-0-eu-central-1.pooler.supabase.com`, פורט `5432`, משתמש `postgres.ynpdtbgmbunntckqmcaf`.
4. להעתיק את `supabase/.env.backup.local.example` אל `supabase/.env.backup.local` ולמלא רק את השורה `NEXESTATE_DATABASE_URL=...` עם הסיסמה במקום `YOUR_DB_PASSWORD`.
5. להריץ בתיקיית הפרויקט: `node scripts/backup/check-pg-dump-env.mjs`. הפלט לא יציג את הסיסמה.
6. להגדיר `BACKUP_PASSPHRASE` בסביבה המקומית בלבד, לא ב-Git.

אחרי שהקובץ קיים אפשר להריץ גיבוי לוגי, הצפנה, SHA256 ושחזור מבודד. מיגרציות מוחזקות לא יוחלו לפני גיבוי מאומת ואישור.

גיבוי חלקי אינו גיבוי מלא. קבצי Storage, Auth וסודות Edge נשמרים בתהליך נפרד.
