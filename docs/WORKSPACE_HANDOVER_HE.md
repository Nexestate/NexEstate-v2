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
| ענף עבודה פעיל | `feature/pack-integrity-and-modules` (`431c392`) עד מיזוג; אחר כך `main` |
| `main` אחרון | `b70a4f1` — מיזוג #231 |
| PR פתוחים | בדקו `gh pr list` אחרי בדיקת שינויים מקומיים |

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

- `VITE_ENABLE_AI_LEASE_PERSIST` — **כבוי** בפרוד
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
- `ai-lease-imports`: 14 אובייקטים (כולל 2 UAT עד ניקוי)
- `20261219130000` helper הוחל; **רישום** מיגרציה ממתין
- `lease_rental_history` — לא קיים
- `apply_lease_import_atomic` — לא קיים
- UAT רענון Storage — **עבר** אחרי #230

## מסמכי MASTER וחבילת הפעלה

- `docs/MASTER_WORK_PROGRESS.md`
- `docs/MASTER_DEVELOPMENT_PROGRAM_HE.md`
- `docs/owner-activation-pack/README_HE.md`
- `docs/RESUME_ON_ANOTHER_PC_HE.md` — פרומפט להמשך סוכן

## משימות ממתינות לאישור בעלים

1. ניקוי שני אובייקטי UAT (Storage UI/API)
2. `record-stage1-migration.sql`
3. Stage 2 History
4. Stage 3 + 3b
5. גלים held: עתידיים, הוצאות, חשבוניות
6. `VITE_ENABLE_AI_LEASE_PERSIST`
7. `VITE_ENABLE_FINANCE_LEDGER`
8. Edge / cron להפעלת חוזים עתידיים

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

אם יש שינויים מקומיים, stash, או commits שלא הועלו: עצרו, שמרו ענף, ואל תדרסו. רק אם העץ נקי אפשר לעדכן מול `origin/main`. **אל** `reset --hard`. טיוטות ייבוא: גם בשרת (`session.json`) אחרי #230.

## נקודת המשך (24.12.2026)

אחרי ניקוי UAT ורישום Stage 1 → Stage 2 → 3 → 3b → preflight persist. פיתוח ממשיך בענפי feature + PR. ראו `RESUME_ON_ANOTHER_PC_HE.md`.