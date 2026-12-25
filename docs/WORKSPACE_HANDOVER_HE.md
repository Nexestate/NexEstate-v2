# מעבר עבודה בין מחשבים — NexEstate

עודכן: 25.12.2026

## זיהוי פרויקט

| פריט | ערך |
|------|-----|
| Repository | `https://github.com/Nexestate/NexEstate-v2` |
| תיקייה מקומית (מחשב משרד) | `C:\Users\User\NexEstate-v2-clean` |
| Supabase ref | `ynpdtbgmbunntckqmcaf` |
| Production | `https://www.nexestate.co` |
| Vercel project | `nexestate_v2` |
| MCP Supabase (Cursor) | `project-0-NexEstate-v2-supabase-nexestate` |

## ענף ו-commit עדכני (מחשב משרד)

| | |
|--|--|
| `main` אחרון | 107784a (#242) — בסיס העבודה |
| Commit הפיתוח שנבדק | `ef75ab1` — העדכון שאחריו מתעד את נקודת ההמשך. לזיהוי HEAD הריצו `git log -1 --oneline` |
| ענף עבודה | `feat/security-search-branding-activation` |
| PR פתוחים | בדקו `gh pr list` אחרי בדיקת שינויים מקומיים |

עדכון מול `origin/main` רק אם העץ נקי.

## סביבת פיתוח

| | |
|--|--|
| Node.js | v26.7.0 (מומלץ LTS 20+ או 22+) |
| npm | 11.19.0 |
| התקנה | `npm ci` או `npm install` |
| שרת מקומי | `npm run dev` → בדרך כלל `http://localhost:5173` |
| בנייה | `npm run build` |
| בדיקות | `npm test` · `npm run test:e2e` |
| תצוגה מקדימה | `npm run preview` |

## משתני סביבה (שמות בלבד — ללא ערכים)

צרו `.env` מ-`.env.example`:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_APP_URL` (אופציונלי מקומי)

דגלים רגישים (Production / Preview ב-Vercel, לא ב-Git):

- `VITE_ENABLE_AI_LEASE_PERSIST` — **כבוי** בפרוד. הפרויקט לא הופיע בחיבור Vercel.
- `VITE_ENABLE_AI_LEASE_STORAGE` — לפי צורך
- `VITE_ENABLE_FINANCE_LEDGER` — **כבוי**
- `VITE_ENABLE_VIDEO_STUDIO` — **כבוי**
- `VITE_ENABLE_MARKETING_VIDEO` / `VITE_ENABLE_PROPERTY_REELS` — כבויים

סודות שרת (Supabase Secrets / לא ב-repo): `RESEND_API_KEY`, `INTEGRATION_CREDENTIALS_KEY`, וכו'.

## MCP ב-Cursor (ללא סודות בקובץ)

הגדירו בפרויקט MCP ל-Supabase NexEstate בלבד (`ynpdtbgmbunntckqmcaf`). אין לשנות הגדרות גלובליות.

## GitHub (פרויקט)

- Push ל-`main` רק דרך PR מאושר — **אין push ישיר ל-main**.
- זהות מומלצת לפרויקט: `Adwrks365` (אימות מקומי: `gh auth status`).

## עדכון #243 — התאמה לפלט הפרודקשן אחרי 38c9ca8

פלט ה-Preflight מהבעלים מאשר 29 חוזים, 31 שוכרים, 30 יחידות ו-writes_enabled=false. ארבע פונקציות ההרשאה מחזירות false ללא זהות. שלושת דליי המסמכים פרטיים וריקים. קיימות הגנות שיתוף ובעלות, אימות מייל להזמנות וחסימת הפעלה ישירה של claim_invites_for_user. חתימה אחת ללא PDF. signed-contracts חסר. גישת PUBLIC ל-get_signing_link_by_token פעילה. גוף complete_signing_by_token תואם לגרסת הפרודקשן שנכללה בחבילה המעודכנת.

בבדיקות מקומיות עברו 628 בדיקות Vitest ו-Build. ארבעת כשלי leaseLifecycle נבעו מתאריך סיום מוקדם מתאריך תחילה בנתוני הדמה. תוקנו נתוני החוזים העתידיים ונשמרה חסימת חוזה שפג תוקפו. עברו 6 בדיקות Deno ובדיקת טיפוסים לחמש פונקציות Edge. ב-PGlite עם הגדרות הפונקציות מהפלט וסכמת בדיקה נבדקו הרשאה, הזמנות, הרשמה, RPC, הפעלה, ביטול והפעלה חוזרת. נבדקו גם שחזור PDF עם חתימה מדומה, דחיית דריסה ושמירת רשומת החתימה המקורית. אין אימות חי של API האחסון או המסירה.

[שלוש חבילות SQL, שחזור יזום ובדיקות יעד](owner-activation-pack/STORAGE_DOCUMENT_ISOLATION_HE.md) · [סדר הפעלה](owner-activation-pack/README_HE.md)

## עדכון #243 — אבטחה והכנה להפעלה

ב-PR #243 הבעלים אימת ב-Production ש-RLS ושער החסימה פעילים, שלושת דליי המסמכים פרטיים וללא שורות קבצים, וקריאת documents ו-agreements-pdf רחבה למשתמשים מחוברים. tenant-documents נשען על תיקייה. signed-contracts חסר. handle_new_user מקבל partner מההרשמה. לארבע פונקציות ההרשאה יש EXECUTE ל-anon ול-authenticated. שני חיבורי MCP דחו קריאת הגדרות, ולכן מצב הפונקציות, ההזמנות וה-RPC הפעילים טרם אומת. אין לבצע החלה בלי בדיקת ההתאמה והאישורים הנפרדים.

בדיקות מקומיות בלבד. PGlite עם סכמת בדיקה ופונקציות מהמאגר בדק ארבעה עזרי הרשאה כאנונימי, 9 הקשרי לקוח ו-service_role, חסימות, קבלת הזמנה אחרי אימות מייל, הרשאות שותף, RPC חתימה, מניעת חתימה חוזרת, החלה וחזרה לאחור. עברו TypeScript, בדיקת טיפוסים של 5 פונקציות Edge, 4 בדיקות Deno עם לקוח מדומה ו-5 בדיקות Vitest ממוקדות. אין אישור חי לגישה, העלאה, הפקת PDF, מסירה או קישורים חתומים.

[הוראות SQL ותנאי עצירה](owner-activation-pack/STORAGE_DOCUMENT_ISOLATION_HE.md) · [סדר ההפעלה](owner-activation-pack/README_HE.md)

## מצב הפעלות עסקיות

לפי דיווח הבעלים Stage 2+3+3b הוחל ידנית וכל 13 הבדיקות עברו. אין להריץ שוב. ספירות אחרי ההחלה 29 חוזים, 31 שוכרים, 30 יחידות, writes_enabled=false. שני חיבורי Supabase דחו קריאה ו-Vercel לא הציג את nexestate_v2. אין אימות עסקי חי נוסף. Persist וכתיבת כרטסת נשארים כבויים לפי המצב האחרון הידוע.

ענף feat/security-search-branding-activation מעל 107784a (#242). הושלמו מיתוג הבית ותקציר באנגלית, חיפוש רב-תחומי עם מסננים בכתובת, הרשמה לפי role ו-intent, עמוד נכס עם מחיר למ״ר, מפרסם ומודעות דומות, הפעלת חוזים דרך RPC ורענון היסטוריה. SQL בידוד מסמכים ותיקון טריגר הרשמה מוחזקים בלבד.
בדיקות מקומיות עברו ב-TypeScript וב-Build, 41 בדיקות ממוקדות, Chromium עם נתוני דמה ברוחבי 360, 390 ו-430, ובדיקות SQL ב-PGlite עם סכמת בדיקה. אין אימות מול Supabase Storage אמיתי. לפני אישור נדרש אימות הרשאות, חתימה וקישורים קיימים בסביבת בדיקה.

## מסמכי MASTER וחבילת הפעלה

- `docs/MASTER_WORK_PROGRESS.md`
- `docs/MASTER_DEVELOPMENT_PROGRAM_HE.md`
- `docs/owner-activation-pack/README_HE.md`
- `docs/owner-activation-pack/UNIFIED_STAGE2_3_3B_COPY_PASTE_HE.md`
- `docs/owner-activation-pack/STAGE4_PERSIST_HE.md`
- `docs/owner-activation-pack/FIRST_REAL_LEASE_IMPORT_HE.md`
- `docs/owner-activation-pack/UNIFIED_EXPENSES_INVOICE_COPY_PASTE_HE.md`
- `docs/owner-activation-pack/FINANCE_LEDGER_ACTIVATION_HE.md`
- `docs/owner-activation-pack/OWNER_SQL_COPY_PASTE_HE.md`
- `docs/RESUME_ON_ANOTHER_PC_HE.md`

## סדר ההפעלות הידני

1. השלמת חבילת האבטחה לפי STORAGE_DOCUMENT_ISOLATION_HE.md באישורים נפרדים. בדיקות מסמכים, הרשמה, RPC וחתימה לפני Stage 4.
2. Stage 4 לפי STAGE4_PERSIST_HE.md. בדיקת Preflight והפעלת שער השרת לאחר אישור.
3. הפעלת VITE_ENABLE_AI_LEASE_PERSIST=true ב-Vercel Production של nexestate_v2 ופרסום באישור נפרד. לבדוק את השער והדגל יחד.
4. הוצאות וחשבוניות לפי UNIFIED_EXPENSES_INVOICE_COPY_PASTE_HE.md לאחר בדיקת המצב ואישור.
5. ייבוא חוזה אמיתי ראשון בידי הבעלים לפי FIRST_REAL_LEASE_IMPORT_HE.md. לבדוק היסטוריה וספירות מול מצב טרום הייבוא.
6. להשאיר VITE_ENABLE_FINANCE_LEDGER כבוי. אין להפעיל cron או Edge ללא אישור נפרד.

## מה לא ב-Git

- `.env`, מפתחות, PAT, `supabase/.env.deploy.local`
- חוזים אמיתיים, גיבויי DB, `.tmp-master-b64.txt` (לא לעלות)
- תוכן IndexedDB / טיוטות מקומיות בדפדפן

## בדיקות תקינות אחרי clone

```powershell
cd NexEstate-v2-clean
git fetch origin
git status
npm ci
npm test
npm run build
```

## שמירת עבודה במחשב השני

אין לבצע `git pull` באופן עיוור. קודם:

1. `git status`
2. `git stash list`
3. `git branch -vv`
4. `git log --oneline origin/main..HEAD` אחרי `git fetch origin` בלבד

אם יש שינויים מקומיים, stash, או commits שלא הועלו: עצרו, שמרו ענף, ואל תדרסו. רק אם העץ נקי אפשר לעדכן מול `origin/main`. **אל** `reset --hard`.

## נקודת המשך ב-Codex וב-Cursor

פתחו את אותה תיקייה ואותו ענף. בדקו git status ו-git log -1. קראו את MASTER ואת חבילת ההפעלה. המשיכו מבדיקת ה-Preflight לאבטחת מסמכים בסביבת בדיקה לאחר קבלת גישה. אין להפעיל את החבילה המאוחדת שוב.
