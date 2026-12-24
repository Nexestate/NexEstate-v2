# פרומפט להמשך סוכן במחשב אחר

העתיקו את הבלוק למטה לשיחה חדשה ב-Cursor (Agent). אין לשנות הגדרות Git גלובליות. אין `reset --hard`, force push, או מחיקת תיקיות.

---

```
המשך פיתוח NexEstate מנקודת העצירה האחרונה.

קרא קודם:
- docs/WORKSPACE_HANDOVER_HE.md
- docs/MASTER_WORK_PROGRESS.md (ראש הקובץ)
- docs/owner-activation-pack/README_HE.md

Repository: https://github.com/Nexestate/NexEstate-v2
Supabase: ynpdtbgmbunntckqmcaf בלבד · https://www.nexestate.co · Vercel nexestate_v2

בצע לפי הסדר:
1. זהה תיקיית עבודה (clone או עדכון). אם יש ספק בגרסה — clone נקי לתיקייה נפרדת (למשל NexEstate-v2-clean) בלי למחוק את העותק הישן.
2. git status · git stash list · git branch -vv. אל תדרוס שינויים מקומיים ואל תעשה pull עיוור.
3. git fetch origin בלבד. רק אם העץ נקי ואין commits מקומיים שלא הועלו: checkout main ועדכון זהיר מול origin/main. אחרת שמור ענף/stash ועצור.
4. npm ci · npm test · npm run build
5. ודא .env מקומי (לא ב-Git) עם VITE_SUPABASE_URL ו-VITE_SUPABASE_ANON_KEY לפרויקט NexEstate.
6. gh auth status — פרויקט Nexestate בלבד.
7. MCP Supabase קריאה בלבד: ספירות חוזים/שוכרים/יחידות, מצב schema_migrations, Storage ai-lease-imports תוך התעלמות מ-.emptyFolderPlaceholder.
8. קריאת PRים פתוחים: gh pr list

מגבלות קשיחות:
- אין persist, אין VITE_ENABLE_FINANCE_LEDGER בפרוד, אין מיגרציות/Edge/cron בפרוד בלי אישור מפורש.
- אין מחיקת נתונים עסקיים · אין RLS חלש · אין PAT/איפוס סיסמה · אין push ל-main.
- #118, #144/#149 HOLD, C1, Video Studio OFF, iCount OFF, 62000 ללא שינוי.
- מחיקת Storage רק UI/API — לא DELETE SQL על storage.objects.

מצב ידוע (24.12.2026):
- #235 ב-main (`4065421`). Stage 1 הושלם. חבילת Stage 2/3/3b והוצאות/חשבוניות עודכנה ולא הוחלה.
- Stage 1 הושלם: ניקוי UAT בממשק Storage, רישום 20261219130000. נותר .emptyFolderPlaceholder.
- ספירות 29/31/30. 12 קבצי Storage בלי placeholder.
- Stage 2/3/3b לא הוחלו. persist כבוי.
- בידוד Storage בפרוד לא אומת בחשבון זר; רק מדיניות RLS ומבודד.

המשך: אישור Stage 2 נפרד; persist כבוי; אל תחיל Stage 3/3b בלי אישור; אל תבצע מיפוי כללי חדש.
```

---

## קבצים מקומיים שלא ב-Git

אם נשארו טיוטות רק ב-IndexedDB בדפדפן הישן — אחרי #230 העלאה ל-Storage + `session.json` מאפשר המשך ממחשב אחר אחרי התחברות לאותו משתמש. העבירו `.env` בערוץ מאובטח (לא Git).
