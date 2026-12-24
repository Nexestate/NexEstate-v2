# ניקוי אובייקטי UAT — רק דרך Storage (לא SQL)

**יעד:** Supabase `ynpdtbgmbunntckqmcaf` · דלי `ai-lease-imports`  
**מצב 24.12.2026:** הבעלים מחק את שני קובצי הבדיקה בממשק Storage. נותר רק `.emptyFolderPlaceholder` בגודל 0 בתים. אין למחוק אותו ב-SQL.

אין למחוק באמצעות `DELETE FROM storage.objects` ב-SQL Editor.

## אובייקטים שנמחקו

1. `9e68d936-b863-4563-9b47-713bfdb1c37a/imports/f92639cc-d1af-43aa-b89b-aeb23a810cb8/original.pdf`
2. `9e68d936-b863-4563-9b47-713bfdb1c37a/imports/f92639cc-d1af-43aa-b89b-aeb23a810cb8/session.json`

אין למחוק את 12 הקבצים הקודמים ואין למחוק תיקיות אחרות.

## אימות

הריצו `sql/stage1-storage-uat-cleanup-verify.sql`. השאילתה מתעלמת מ-`.emptyFolderPlaceholder`.

צפוי אחרי הניקוי שבוצע:

- `remaining_uat_objects` = `0`
- `ai_lease_imports_excluding_placeholder` = `12`
- `empty_folder_placeholders` = `1` (או `0` אם הממשק מחק גם את סימון התיקייה)
- חוזים 29 · שוכרים 31 · יחידות 30

רישום Stage 1 (`20261219130000`) כבר בוצע.
