# PR #37 — חבילת אישור פריסה (כספת מסמכים)

**לא לפרוס לפני אישור נפרד.**  
**תלות Frontend:** מומלץ למזג **[PR #46](https://github.com/Nexestate/NexEstate-v2/pull/46)** (`fetchProperties` embed) לפני או יחד עם #37 — אותה תיקון נדרש לרשימות נכסים/כספת ב-Supabase.

---

## זיהוי

| שדה | ערך |
|-----|-----|
| PR | **#37** |
| ענף | `infra/pr6-tenant-documents-migration-ready` |
| SHA | יתעדכן אחרי push אחרון |
| E2E | `LOCAL_E2E_SUPABASE=1 npx playwright test -c playwright.local.config.ts` → **5/5 PASS** |
| תוצאות | `docs/PR37_E2E_LOCAL_RESULTS_DEC2026.md` |

---

## תאימות Production

- מיגרציית מסמכים בפרוד: `20261017130000_tenant_document_files.sql` כבר ב-`main` (bucket `tenant-documents`, עמודת `document_files`).
- שינויי #37 על הענף: נתיבי Storage v2, RLS שיתוף partner, שירות frontend — **ללא מיגרציה חדשה חובה** אם פרוד כבר על 20261017130000 (לאשר לפי השוואת policies).

---

## פריסה מתואמת

1. אימות Storage policies בפרוד תואמות לענף (או migration policy אם הופרדה).
2. פריסת Frontend (Vercel) **אחרי** #46 אם רלוונטי.
3. Smoke: העלאה, כספת, partner share, intruder deny.

---

## כשל חלקי / עצירה

- עצור אם העלאות נכשלות המונית או מסמכים נראים ללא RLS.
- Forward-fix frontend; אל תמחק אובייקטים מ-Storage ללא אישור.
- גיבוי: PITR/Storage — לפי מדיניות פרוד (בעלים מאמת).

---

## מסמך ללא חוזה פעיל (החלטה עסקית)

כיום `uploadTenantDocument` דורש חוזה **פעיל** עם `property_id` (או התאמה מפורשת לנכס).  
**סיבה:** שיוך מסמך לנכס ונתיב Storage `{manager}/{property}/{tenant}/…`.

אם נדרש "שוכר לפני חוזה":

- זרימה מוצעת: **טיוטת שוכר + חוזה עתידי/טיוטה** (לא הרחבת RLS).
- **לא** לפתוח העלאה גלובלית ללא `property_id` (מניעת קבצים יתומים).

E2E מאשר: כשל העלאה ללא חוזה פעיל **ללא** metadata חדש — **התנהגות רצויה** עד מוצר "לפני חוזה" מוגדר.