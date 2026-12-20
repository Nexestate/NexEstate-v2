# גיבוי NexEstate — מדריך Dashboard ו-pg_dump (שלב-אחר-שלב)

**פרויקט:** `ynpdtbgmbunntckqmcaf` · **אין** להדביק סיסמאות או URI בצ'אט או ב-Git.

---

## חלק א׳ — בדיקה ראשונה ב-Dashboard (ללא PAT)

1. פתיחת https://supabase.com/dashboard/project/ynpdtbgmbunntckqmcaf
2. **Project Settings → General** — וידוא שם הפרויקט ו-ref תואמים לטבלה למעלה.
3. **Database → Backups**
   - אם התוכנית כוללת גיבוי יומי: רשום תאריך הגיבוי האחרון.
   - אם יש **Download** / **Restore to new project** — זה עותק לוגי; שמור מחוץ ל-Git.
4. **Database → Migrations** — רק לוודא שאין פעולת restore בטעות על פרויקט אחר.
5. תיעוד מקומי: צור תיקייה  
   `%USERPROFILE%\NexEstate-prod-backups\<YYYY-MM-DDTשעה>`  
   ושמור שם צילום מסך של מסך הגיבויים + תאריך.

---

## חלק ב׳ — גיבוי SQL ישיר (PostgreSQL URI + סיסמת DB)

זו האפשרות המומלצת כשה-CLI מחזיר `401 Invalid access token` — **בלי** הרחבת Management API.

### הכנה (פעם אחת)

1. Dashboard → **Project Settings → Database**
2. העתק **Connection string → URI** (מצב Session pooler או Direct — ל-dump מלא Direct לעיתים פשוט יותר).
3. הגדר סיסמה: **Database password** (Reset רק אם אין בכספת).
4. בפרויקט המקומי (קובץ ב-`.gitignore`):

   ```text
   # supabase/.env.backup.local (דוגמה — אל תעלה ל-Git)
   NEXESTATE_DATABASE_URL=postgresql://postgres.[ref]:[PASSWORD]@...
   ```

5. בדיקת סביבה בלי הדפסת סודות:

   ```powershell
   cd C:\Users\User\nx-product-completion
   node scripts/backup/check-pg-dump-env.mjs
   ```

### הרצת dump (PowerShell)

דורש `pg_dump` מותקן (PostgreSQL client או `choco install postgresql`).

```powershell
$dest = "$env:USERPROFILE\NexEstate-prod-backups\$(Get-Date -Format 'yyyy-MM-ddTHH-mm-ss')"
New-Item -ItemType Directory -Path $dest -Force
# טען URI מהקובץ המקומי בלבד:
$uri = (Get-Content supabase\.env.backup.local -Raw).Trim() -replace '^NEXESTATE_DATABASE_URL=',''
& pg_dump $uri --schema=public --schema=auth --schema=storage -Fc -f "$dest\nexestate-public-auth-storage.dump"
```

אופציונלי (SQL טקסטואלי כמו הסקריפטים):

```powershell
& pg_dump $uri --schema=public --schema=auth --schema=storage --no-owner --no-privileges -f "$dest\schema-public-auth-storage.sql"
```

### אימות

1. גודל קובץ > 0 וגדל בהמשך לנפח הפרויקט.
2. אם קיים manifest מהרצת CLI קודמת:  
   `node scripts/verify-backup-manifest.mjs` עם הנתיב החדש.
3. **שחזור מבודד:** רק לפרויקט Supabase **חדש** או מכונה מקומית — לא לפרודקשן.

---

## חלק ג׳ — PAT חדש ל-CLI (אם בכל זאת נדרש)

1. https://supabase.com/dashboard/account/tokens → **Generate new token**
2. **בפועל:** אחרי יצירה, בדוק באיזה פרויקטים אפשר לבחור את הטוקן — אל תניח בידוד אוטומטי.
3. עדכן `supabase/.env.deploy.local` (לא ב-Git).
4. הרץ:

   ```powershell
   node scripts/production-manual-backup.mjs
   node scripts/verify-backup-manifest.mjs
   ```

5. הצלחה = `schema-public-auth-storage.sql`, `roles.sql`, `data-public.sql` + manifest **PASS**.

---

## מה לא נכלל ב-dump

| נושא | פעולה |
|------|--------|
| **Storage** (קבצי PDF) | חבילה נפרדת — `docs/backup/STORAGE_BACKUP_APPROVAL_PACK_HE.md` |
| **MCP read token** | אסור ל-dump |
| **29 חוזי פרודקשן** | לא נוגעים עד אישור נפרד |

---

## אחרי גיבוי + שחזור מבודד מאומתים

אישור מרוכז אחד (בעלים): `docs/APPROVAL_PACK_OWNER_HE.md` + `docs/APPROVAL_PACK_SENSITIVE_INFRA_HE.md` — Storage, פורטל שוכרים, `ai_lease_import_jobs`, טיוטות בשרת, העדפות, גרסאות חוזים, התראות מתוזמנות.