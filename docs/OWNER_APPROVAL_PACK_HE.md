# חבילת אישור מרוכזת — גיבוי, Storage וכתיבה עסקית

**יעד:** Supabase `ynpdtbgmbunntckqmcaf` בלבד · **אין** להחיל לפני שסימנתם את כל סעיפי «לפני ההחלה» למטה.

---

## חלק א — פעולות ממך (גיבוי, ~15 דקות)

1. פתחו [Database Settings](https://supabase.com/dashboard/project/ynpdtbgmbunntckqmcaf/settings/database) (לא לשלוח סיסמה בצ'אט).
2. אם צריך: **Reset database password** → העתיקו לזיכרון מקומי בלבד.
3. ב-**Connection string → URI** בחרו **Session pooler** (IPv4):
   - מארח: `aws-0-eu-central-1.pooler.supabase.com`
   - פורט: `5432`
   - משתמש: `postgres.ynpdtbgmbunntckqmcaf`
4. בתיקיית `NexEstate-v2-clean`:
   ```powershell
   copy supabase\.env.backup.local.example supabase\.env.backup.local
   ```
   מלאו שורה אחת: `NEXESTATE_DATABASE_URL=postgresql://postgres.ynpdtbgmbunntckqmcaf:<סיסמה>@aws-0-eu-central-1.pooler.supabase.com:5432/postgres`
5. ```powershell
   node scripts/backup/check-pg-dump-env.mjs
   ```
   צפוי: זיהוי `pg_dump` (Docker `postgres:17` אם אין מקומי).
6. הגדירו מקומית בלבד: `$env:BACKUP_PASSPHRASE = '<מכספת>'`
7. ```powershell
   node scripts/backup/run-full-logical-backup.mjs
   node scripts/backup/verify-backup-bundle.mjs <שם-תיקיית-הגיבוי>
   ```

**מה נכלל בגיבוי המלא:** תפקידים, סכימות `public`/`auth`/`storage`, נתוני public, משתמשי Auth (רגיש), מטא-דאטה Storage (לא קבצי PDF). רשימה מלאה: `docs/BACKUP_FULL_SCOPE_AND_LIMITATIONS_HE.md`.

---

## חלק ב — שחזור מבודד (לפני כל שינוי בפרוד)

1. פרויקט Supabase **חדש** או Postgres מקומי — **לא** על `ynpdtbgmbunntckqmcaf` בניסיון ראשון.
2. שחזרו לפי סדר: `roles.sql` → סכימה → `data-public` → auth → storage metadata.
3. ```powershell
   node scripts/backup/restore-isolated-postgres-drill.mjs
   ```
   (או שחזור ידני לפי `docs/BACKUP_FULL_SCOPE_AND_LIMITATIONS_HE.md`)
4. אמתו: `SELECT count(*) FROM public.leases` = **29**, RLS לדוגמה, התחברות משתמש בדיקה.

---

## חלק ג — מיגרציית Storage מוחזקת (לא להחיל עדיין)

**קובץ:** `supabase/migrations-held/20261219130000_storage_policy_helper_held.sql`

**שורש הבעיה:** מדיניות Storage קוראת ל-`broker_public_profiles` / `agency_public_profiles` בלי SELECT ל-`authenticated` → שגיאה 42501 בהעלאה/הורדה של `ai-lease-imports`.

**מה המיגרציה עושה:** פונקציית `SECURITY DEFINER` `broker_or_agency_media_is_public` + עדכון מדיניות — **בלי** GRANT רחב על טבלאות הפרופיל.

**גיבוי לפני:** חלק א+ב הושלמו ואומתו.

**אחרי החלה (רק באישורכם):**
```powershell
npx supabase link --project-ref ynpdtbgmbunntckqmcaf
npx supabase db push --include-all   # רק אחרי שהקובץ הועבר מ-migrations-held ל-migrations ואישור מפורש
```
בפועל: להחיל את SQL הספציפי דרך migration מבוקרת, לא ידנית בפרוד בלי תיעוד.

**Rollback:** בסוף הקובץ — החזרת מדיניות קודמת, `REVOKE`/`DROP FUNCTION`.

**בדיקות הרשאות אחרי החלה:**
- broker מחובר: העלאת קובץ דמו ל-`ai-lease-imports`, הורדה, כישלון צפוי בלי session.
- ללא שינוי בטבלאות `leases` / `tenants` / `property_units`.

---

## חלק ד — אישור כתיבה עסקית (נפרד מ-Storage)

רק אחרי חלקים א–ג:

- [ ] גיבוי מלא + SHA256 + שחזור מבודד אומתו.
- [ ] Storage לייבוא עובד או כשל מוסבר ומתועד.
- [ ] אין שינוי בספירות פרוד (29/31/30).
- [ ] תוכנית rollback: כיבוי `VITE_ENABLE_AI_LEASE_PERSIST` ב-Vercel + שחזור מגיבוי אם נדרש.

**הפעלה ב-Vercel (רק באישור):** משתנה `VITE_ENABLE_AI_LEASE_PERSIST` = לא מוגדר / `false` כיום; להפעיל רק אחרי סימון כל התיבות למעלה.

---

## חלק ה — הפרדת GitHub (פרויקט בלבד)

מדריך מלא: `docs/GITHUB_ACCOUNT_SEPARATION_HE.md`

סיכום קצר:
```powershell
cd C:\Users\User\NexEstate-v2-clean
$env:GH_CONFIG_DIR = 'C:\Users\User\NexEstate-v2-clean\.gh-nexestate'
gh auth login   # Nexestate
git config --local user.name "Nexestate"
git config --local user.email "<מייל הנכס>"
git config --local credential.https://github.com.helper ""
git config --local credential.https://github.com.helper "!gh auth git-credential"
gh api user --jq .login   # צפוי Nexestate
```

**בדיקת `unit-and-build` חובה לפני מיזוג:** GitHub → Repository → Settings → Rules → Ruleset **Protect main** → הוספת required status check `unit-and-build` (ו-`playwright` אם רוצים). כיום ה-ruleset דורש PR בלבד, **ללא** בדיקות חובה — נדרש admin על `Nexestate/NexEstate-v2`.

---

## חיסכון ב-CI

- Push מרוכז אחרי בדיקות מקומיות (`vitest` ממוקד, `tsc -b`, `npm run build`).
- PR לתיעוד (#220, #216) — לסגור או לעדכן בלי למזג ענפים ישנים; לעדכן `MASTER_WORK_PROGRESS.md` ישירות.
- אין להפעיל AI חיצוני / שירותים בתשלום / `VITE_ENABLE_AI_LEASE_PERSIST` ללא אישור.