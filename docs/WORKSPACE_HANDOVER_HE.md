# מעבר עבודה בין מחשבים — NexEstate

עודכן: 24.12.2026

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
| `main` אחרון | יתעדכן אחרי מיזוג הרחבת MASTER |
| ענף עבודה | `docs/master-growth-detail` |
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

- `VITE_ENABLE_AI_LEASE_PERSIST` — **כבוי** בפרוד. אישור Stage 4 קיים, אך Vercel CLI הנוכחי אינו על `nexestate_v2`.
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

## מצב פרודקשן (קריאה בלבד, 24.12.2026)

- חוזים 29 · שוכרים 31 · יחידות 30
- `ai-lease-imports`: 12 קבצים + `.emptyFolderPlaceholder` אחד (0 בתים)
- Stage 1 **הושלם**: ניקוי UAT בממשק Storage, רישום `20261219130000`
- `lease_rental_history` — לא קיים
- `apply_lease_import_atomic` — לא קיים
- `apply_lease_contract_fields` — לא קיים
- שער persist בשרת — לא קיים עד Stage 3
- `operating_expenses` — לא קיים
- דלי `ai-invoice-imports` — לא קיים
- כרטסת: views ו-RPC קיימים; `billing_charges=0`; `payment_receipts=0`
- Production על `e34e4af`: כרטסת לקריאה פורסמה; כתיבה נשארת כבויה עד אישור נפרד
- בידוד Storage בפרוד **לא** אומת בחשבון זר
- persist כבוי
- אישור החלה ניתן; הסוכן לא החיל כי אין ערוץ כתיבה פעיל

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

## משימות ממתינות — אישור כבר ניתן, חסרה גישת כתיבה

1. חבילה מאוחדת Stage 2+3+3b — `UNIFIED_STAGE2_3_3B_COPY_PASTE_HE.md` (אושר, לא הוחל: אין כתיבת SQL)
2. שלב 4 persist — רק אחרי הצלחת סעיף 1, כולל Vercel Production של `nexestate_v2`
3. הוצאות תפעול ודלי חשבוניות — `UNIFIED_EXPENSES_INVOICE_COPY_PASTE_HE.md` (אושר, לא הוחל)
4. `VITE_ENABLE_FINANCE_LEDGER` — עדיין כבוי, אישור נפרד
5. Edge / cron להפעלת חוזים עתידיים — לא להפעיל
6. בדיקת בידוד Storage בפרוד עם חשבון נוסף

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

## נקודת המשך (24.12.2026)

#238 מוזג ל-`main` (`07969de`). Stage 1 הושלם. אישור החלה ניתן, אך Stage 2+3+3b לא הוחל כי אין ערוץ כתיבה. persist כבוי. ראו `RESUME_ON_ANOTHER_PC_HE.md`.
