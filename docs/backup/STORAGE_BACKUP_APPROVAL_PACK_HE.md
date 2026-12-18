# חבילת אישור — גיבוי Storage ותשתית שחזור (NexEstate)

**סטטוס:** תשתית מוכנה לאישור · **אין** העתקת קבצי Storage אמיתיים · **אין** PITR · **אין** העלאה ל-GitHub  
**פרויקט בלבד:** `ynpdtbgmbunntckqmcaf` · ארגון `vibfmfmvkhypcwxfxulx` · `https://nexestate.co`  
**תאריך מלאי:** 18.12.2026  
**מלאי חוזר אחרי העלאת חוזה באתר:** `storage.objects` = 0, כולל `ai-lease-imports`. הדלי והמדיניות קיימים. הקובץ שהועלה באתר כנראה נשאר במכשיר, או שההעלאה נכשלה בשקט בגרסה הקודמת. הגל הנוכחי מציג הצלחה או כישלון שמירה במפורש.

מסמך זה מסכם יעד, הצפנה, גישה, נפח, ומה עדיין דורש אישור בעלים לפני העתקת אובייקטי Storage.

## 1. יעד מקומי (מחוץ ל-Git)

| פריט | ערך |
|------|------|
| תיקיית גיבוי | `%USERPROFILE%\NexEstate-prod-backups` |
| יעד מוצפן מוצע | `%USERPROFILE%\NexEstate-prod-backups\encrypted` |
| מפתחות (מוצע, עדיין לא נוצר) | `%USERPROFILE%\NexEstate-backup-keys` או כספת בעלים |
| בתוך Git? | לא — הנתיב מחוץ ל-worktree |
| דיסק `C:` בזמן הבדיקה | כ־**199 GB** פנויים |

הסקריפטים מסרבים ליעד בתוך Git, ל-URL ציבורי, ולכל דגל/משתנה של העלאה (`--upload`, GitHub, S3, GCS, B2, rclone).

## 2. הצפנה

- שיטה ממומשת כעת: **AES-256-GCM** במעטפת `NXBK1` (scrypt) דרך `scripts/production-backup-encrypt-local.mjs`.
- חלופה לבעלים: `age` או `openssl enc -aes-256-gcm` אם יותקנו במחשב הבעלים.
- מפתח/`BACKUP_PASSPHRASE`: רק בכספת או בתיקיית מפתחות מחוץ ל-Git. אסור להדפיס, לקמט, או לשמור בלוג.
- ההצפנה רצה רק על תיקיית dump **שכבר מקומית**. אין העלאה לשום יעד.

`age` ו-`openssl` לא נמצאו ב-PATH במחשב הבדיקה; Node (`aes-256-gcm`) זמין.

## 3. גישה והרשאות

- מלאי Storage בוצע ב-`npx supabase db query --remote=ynpdtbgmbunntckqmcaf --read-only` כ־`supabase_read_only_user` (`rolbypassrls=true`).
- ACL של תיקיית הגיבוי:
  - `DESKTOP-J1TE8AN\User` — Full
  - `SYSTEM` / `Administrators` — Full (ירושה)
  - `CodexSandboxUsers` — **Read/Execute** (לא Full)
- המלצה לבעלים: להסיר גישת `CodexSandboxUsers` אם אין צורך תפעולי, ולהשאיר משתמש הבעלים בלבד + מנהלים.

אין שינוי Secrets, אין שינוי מדיניות ייצור, ואין כתיבה ל-Production.

## 4. נפח Storage בייצור (מטא-דאטה בלבד)

לא הורדו תוכן קבצים ולא נרשמו שמות אובייקטים (עלולים להכיל PII).

| Bucket | Public | אובייקטים | בתים |
|--------|--------|-----------|------|
| agreements-pdf | לא | 0 | 0 |
| ai-lease-imports | לא | 0 | 0 |
| avatars | כן | 0 | 0 |
| broker-public-media | לא | 0 | 0 |
| documents | לא | 0 | 0 |
| marketing-listing-images | לא | 0 | 0 |
| marketing-listing-videos | לא | 0 | 0 |
| property-media-private | לא | 0 | 0 |
| tenant-documents | לא | 0 | 0 |
| **סה״כ** | 9 buckets | **0** | **0** |

Dump לוגי **אינו** כולל את בייטי הקבצים — רק מטא-דאטה של Storage בתוך SQL.

עותק לוגי אחרון שנבדק מקומית: `%USERPROFILE%\NexEstate-prod-backups\2026-12-18T06-33-15`.

## 5. סקריפטים שנוספו

| סקריפט | תפקיד |
|--------|--------|
| `scripts/production-storage-backup-plan.mjs` | מלאי קריאה-בלבד + כתיבת PLAN JSON מקומי |
| `scripts/production-backup-manifest.mjs` | SHA-256 לקבצי dump אחרי גיבוי לוגי |
| `scripts/verify-backup-manifest.mjs` | בדיקת שלמות מול המניפסט |
| `scripts/production-backup-encrypt-local.mjs` | הצפנת תיקיית dump מקומית בלבד |
| `scripts/lib/backup-destination-guard.mjs` | סירוב ליעד Git / העלאה חיצונית |
| `scripts/production-backup-ops.mjs` | בריאות גיבוי, לוג כשל, retention dry-run · בלי העתקת Storage |

גיבוי לוגי קיים נשאר: `scripts/production-manual-backup.mjs`.

## 6. שמירה, תזמון, והתראת כשל

**שמירה מוצעת (עותקים מקומיים בלבד):** יומי 7 · שבועי 4 · חודשי 6. מחיקה אוטומטית רק אחרי אישור בעלים.

**תזמון מומלץ:**
1. Dump לוגי יומי ב־02:30 שעון ישראל.
2. מניפסט + אימות מיד אחרי כל dump.
3. תרגיל שחזור מבודד שבועי על `supabase_db_nexestate-v2` (פורט `54422`) בלבד.
4. העתקת אובייקטי Storage — חסומה עד אישור נפרד.

**התראת כשל:** `scripts/production-backup-ops.mjs` כותב `OK`/`FAIL` אל `%USERPROFILE%\NexEstate-prod-backups\backup-ops.log` אם אין dump עדכני או מניפסט. התראת in-app (`backup.failed`) אפשרית בהמשך דרך hook WP-D המוחזק — לא הופעלה עכשיו. תזמון Windows Task Scheduler לא הוגדר בלי אישור בעלים.

**לא בוצע ולא מאושר כאן:** רכישת PITR, תוסף גיבוי בתשלום, העלאה ל-GitHub / אחסון ציבורי.

## 7. שחזור מבודד

מותר רק מול Docker המקומי `supabase_db_nexestate-v2` / `127.0.0.1:54422`.  
אסור: `supabase_db_Insytix`, פרויקטים אחרים, ושחזור על Production.

**תוצאת תרגיל 18.12.2026 (עותק `2026-12-18T06-33-15`):**
- נוצר DB זמני `nexestate_iso_restore_check` בתוך `supabase_db_nexestate-v2` בלבד.
- נדרש bootstrap מקומי: תפקיד `supabase_admin` + schema `extensions` (`pgcrypto`, `uuid-ossp`).
- שחזור schema + data הצליח: 57 טבלאות public, 29 leases, 3 profiles, 0 אובייקטי Storage (ה-dump הלוגי אינו כולל בייטי קבצים).
- ה-DB הזמני נמחק בסיום. Production לא שוחזר ולא שונה.
- `psql` לא היה ב-PATH של Windows; השימוש היה דרך `docker exec` על הקונטיינר המאושר.

## 8. מה עדיין דורש אישור בעלים לפני העתקת קבצי Storage אמיתיים

1. אישור מפורש להוריד בייטים של אובייקטים מ-Production Storage (גם אם כרגע הספירה 0).
2. יעד סופי לקבצים המוצפנים (מקומי בלבד מול אחסון פרטי עתידי) — בלי GitHub.
3. יצירת `BACKUP_PASSPHRASE` / מפתח `age` ושמירתו מחוץ ל-Git.
4. האם להצפין גם dumps לוגיים קיימים במקום, או רק עותקים חדשים.
5. מדיניות שמירה סופית והרשאת prune מקומי.
6. הידוק ACL של תיקיית הגיבוי.
7. האם להפעיל התראת in-app אחרי כשל גיבוי.

עד לאישורים אלה: מותר מלאי מטא-דאטה, dump לוגי, מניפסט, הצפנה מקומית של dump, ותרגיל שחזור מבודד. **אסור** להעתיק קבצי Storage אמיתיים.
