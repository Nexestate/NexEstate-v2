# פרומפט להמשך סוכן במחשב אחר

העתיקו את הבלוק למטה לשיחה חדשה ב-Codex או ב-Cursor. אין לשנות הגדרות Git גלובליות. אין `reset --hard`, force push, או מחיקת תיקיות.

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
2. git status · git branch -vv · git log -1. המשך באותו ענף feat/security-search-branding-activation מעל 107784a. קוד הפיתוח שנבדק ב-ef75ab1. אל תדרוס שינויים מקומיים.
3. קרא את docs/MASTER_DEVELOPMENT_PROGRAM_HE.md ואת docs/owner-activation-pack/STORAGE_DOCUMENT_ISOLATION_HE.md.
4. לפי דיווח הבעלים Stage 2+3+3b הוחל ידנית וכל 13 הבדיקות עברו. אין להריץ שוב. ספירות אחרי ההחלה 29 חוזים, 31 שוכרים, 30 יחידות, writes_enabled=false. שני חיבורי Supabase דחו קריאה ו-Vercel לא הציג את nexestate_v2. אין אימות חי נוסף. Persist וכתיבת כרטסת נשארים כבויים לפי המצב האחרון הידוע.

ענף feat/security-search-branding-activation מעל 107784a (#242). הושלמו מיתוג הבית ותקציר באנגלית, חיפוש רב-תחומי עם מסננים בכתובת, הרשמה לפי role ו-intent, עמוד נכס עם מחיר למ״ר, מפרסם ומודעות דומות, הפעלת חוזים דרך RPC ורענון היסטוריה. SQL בידוד מסמכים ותיקון טריגר הרשמה מוחזקים בלבד.
בדיקות מקומיות עברו ב-TypeScript וב-Build, 41 בדיקות ממוקדות, Chromium עם נתוני דמה ברוחבי 360, 390 ו-430, ובדיקות SQL ב-PGlite עם סכמת בדיקה. אין אימות מול Supabase Storage אמיתי. לפני אישור נדרש אימות הרשאות, חתימה וקישורים קיימים בסביבת בדיקה.

המשך מבדיקת אבטחת מסמכים בסביבת בדיקה. סדר ההפעלות ב-README של החבילה. אין לשנות פרודקשן ללא אישור.
```

---

## קבצים מקומיים שלא ב-Git

אם נשארו טיוטות רק ב-IndexedDB בדפדפן הישן — אחרי #230 העלאה ל-Storage + `session.json` מאפשר המשך ממחשב אחר אחרי התחברות לאותו משתמש. העבירו `.env` בערוץ מאובטח (לא Git).
