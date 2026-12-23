# חבילת אישור מרוכזת — Storage, שמירה עסקית וגיבוי נקודתי

**יעד:** Supabase `ynpdtbgmbunntckqmcaf` בלבד.  
**אין להחיל** אף סעיף בפרודקשן לפני אישור מפורש.

## מדיניות פיתוח (23.12.2026)

- המערכת בפיתוח, בלי לקוחות מסחריים פעילים. כל המשתמשים כרגע של הבעלים לבדיקה.
- הנתונים הקיימים שייכים לנכס הבעלים. חלקם לא עדכניים. העדכון המתוכנן הוא ייבוא חוזים אמיתיים, לא תיקון ידני.
- **אין** מחיקה, איפוס מסד, איפוס סיסמת Postgres, PAT חדש או שדרוג חבילה.
- גיבוי מלא + שחזור מאומת הם **תנאי להשקה מסחרית**, לא תנאי לכל שינוי בפיתוח.
- לפני שינוי רגיש: ייצוא נקודתי של הרשומות/המדיניות המושפעות.

---

## חלק א — מיגרציית Storage מוחזקת (לא הוחלה)

**קובץ:** `supabase/migrations-held/20261219130000_storage_policy_helper_held.sql`  
**Rollback:** `supabase/migrations-held/20261219130000_storage_policy_helper_rollback_held.sql`  
**לא להחיל:** `20261219120000_storage_profile_select_held.sql` (מחזיר DML מיותר).

**שורש:** `broker_public_media_public_read` קורא ל-`broker_public_profiles` / `agency_public_profiles` בלי SELECT ל-`authenticated` → 42501 גם על `ai-lease-imports`.

**בדיקה מבודדת שבוצעה:** `node scripts/local-storage-policy-helper-drill.mjs` על Docker `postgres:17`.
- שוחזר 42501 בלי SELECT.
- אחרי helper: קריאת `ai-lease-imports` ו-`broker-public-media` הצליחה.
- לא נוסף GRANT SELECT על טבלאות הפרופיל.
- משתמש זר לא קרא קבצי ייבוא של אחר.
- Rollback החזיר 42501 והסיר את הפונקציה.

**ייצוא נקודתי לפני החלה (קריאה בלבד):**
- הגדרת המדיניות `broker_public_media_public_read`
- `has_table_privilege` על שתי טבלאות הפרופיל
- ספירת אובייקטים ב-`storage.objects` לפי bucket

**סיכון:** SECURITY DEFINER קורא פרופילים בלי לחשוף את הטבלה. נשאר `search_path` קבוע. אין שינוי בחוזים/שוכרים/יחידות.

**אחרי החלה (רק באישור):** העלאה/הורדה של PDF סינתטי ל-`ai-lease-imports` עם broker, כשל בלי session, משתמש אחר חסום. ספירות 29/31/30 ללא שינוי.

---

## חלק ב — שמירה עסקית של ייבוא חוזים (לא הופעלה)

הקוד מוכן מאחורי `VITE_ENABLE_AI_LEASE_PERSIST` (כבוי בפרוד).

כולל: יצירה, עדכון שדות חסרים בלבד, החלפת שוכר, חוזה עתידי (`is_active=false` עד תחולה), צילום נקודתי לפני כתיבה, היסטוריה.

**תנאי להפעלה בפרוד (אישור נפרד):**
1. החלת Storage helper אם רוצים שמירת מסמך מקורי בשרת.
2. החלת `supabase/migrations-held/20261223160000_lease_rental_history_held.sql`. בלי הטבלה השמירה נחסמת — אין שמירה חלקית.
3. הפעלת `VITE_ENABLE_AI_LEASE_PERSIST=true` ב-Vercel.
4. Rollback: כיבוי הדגל; אם הוחלה היסטוריה — DROP לפי סוף קובץ ה-held; נתוני חוזים קיימים לא נמחקים אוטומטית.

**סיכון:** כתיבה אמיתית ל-29/31/30. הגנה: דגל כבוי, RLS, בלי דריסת שדה קיים, בלי מחיקת שוכר/חוזה קודם, חסימה עם סיבה בעברית.

---

## חלק ג — גיבוי מלא (נדחה להשקה מסחרית)

אין לאפס סיסמה ואין ליצור PAT כרגע.  
גיבוי לוגי מלא, הצפנה אוטומטית ותרגיל שחזור מקיף יושלמו לפני פתיחה ללקוחות חיצוניים.  
הוראות ישנות נשארות ב-`docs/BACKUP_OWNER_STEPS_HE.md` לשימוש באותו שלב בלבד.

---

## חלק ד — GitHub ו-CI (ללא שינוי גלובלי)

מדריך: `docs/GITHUB_ACCOUNT_SEPARATION_HE.md`  
`unit-and-build` עדיין לא required check ב-Protect main — דורש admin ב-`Nexestate`.
