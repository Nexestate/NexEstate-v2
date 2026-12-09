# Vercel — קישור `nexestate_v2` (בלי לפגוע ב-ADWRKS)

## מצב CLI (2026-12-09)

- `vercel whoami` → חשבון פעיל
- `vercel teams ls` → רק **`adwrks`** — **אין** team NexEstate ברשימה
- `vercel project ls` → **אין** `nexestate_v2` תחת `adwrks`

לכן פריסת Frontend ל-`https://nexestate.co` עדיין דורשת זיהוי הפרויקט תחת החשבון/צוות הנכון.

## צעדים מומלצים (Dashboard — ללא ניתוק גלובלי)

1. התחברו ל-[vercel.com](https://vercel.com) עם חשבון שבו קיים **`nexestate_v2`** (לעיתים ארגון NexEstate נפרד מ-Adwrks).
2. **Project Settings → Git** — ודאו repository: `Nexestate/NexEstate-v2`, branch production: `main`.
3. **Deployments** — אחרי merge PR, בדקו deploy אוטומטי או **Redeploy** ידני.
4. **Environment Variables** — הוסיפו/אמתו `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`; דגלים לפי `docs/FEATURE_FLAGS_ROLLOUT_DEC2026.md`.

## CLI (אופציונלי, רק אחרי שה-team מופיע)

```powershell
cd C:\Users\User\NexEstate-v2
npx vercel teams ls                    # חייב להופיע team של NexEstate
npx vercel link --project nexestate_v2 --yes   # רק אחרי בחירת team נכון
```

**אין** להריץ `vercel link` תחת team `adwrks` — זה יקשר לפרויקט שגוי.

## אימות GitHub

- Repo: `Nexestate/NexEstate-v2`, default branch: `main`
- Merge PR → בדוק **GitHub Deployments** / Vercel preview על ה-PR לפני הפעלת דגלים בפרוד.