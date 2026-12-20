# גל 10ב — דוח מסירה: סביבת בדיקת ייבוא (Workbench)

## סיכום

שלב 3 בייבוא חוזים הוחלף מטופס ארוך (`LeaseImportReviewStep` + טבלאות כפולות) ל-**`LeaseImportReviewWorkbench`**: פאנל נתונים + PDF בחלוקה 58/42 (ידית רוחב), עריכה נקודתית, מצבי ממוקד/כל הפרטים/מתקדם, השלמה מקטלוג, תנאים כספיים באזור אחד, נספח/מורחב ב-`<details>`.

## השוואה ל-PR #195 (אותו fixture סינתטי)

| מדד | #195 (בערך) | 10ב (מדיד) | הערה |
|-----|-------------|------------|------|
| שדות `input` גלויים במצב ממוקד | ~40+ | **0** | Playwright + workbench |
| שדות אופציונליים ריקים בממוקד | רבים | **0** | Vitest אמרטק corpus |
| גלילת עמוד לפעולות | נדרשת | **לא** | פס תחתון דביק |
| גובה PDF ב-1920×1080 | קטן | **~894px** | `docPaneHeight` |
| גלילה פנימית בפאנל נתונים 1920 | — | scrollHeight **2730** בתוך split (לא גלילת עמוד מלאה) | תוכן בפאנל, PDF דביק |
| טבלאות כפולות | כן | **לא** | הוסרו כרטיסים כפולים |

**יעד 60%:** בפריסת 1920×1080 המשתמש רואה במסך הראשון את הכותרת, ספירות, תנאים כספיים, שוכר, PDF מלא ופעולות — ללא עמוד טופס יחיד של אלמנטי הזנה. אורך הגלילה הכולל של **העמוד** ירד מעשרות «מסכי טופס» לגלילה ממוקדת בפאנל נתונים בלבד (ה-PDF נשאר במסגרת).

צילומים ו-JSON: `test-results/workbench-metrics/` (נוצר ב-`e2e/lease-import-workbench-metrics.spec.ts`).

## OCR / Parser — אמרטק (`commercial-per-sqm` corpus)

| שדה | תוצאה |
|-----|--------|
| שם שוכר | זוהה (אמרטק) |
| ח.פ. | 516136066 |
| שטח נטו | 190 |
| תחילת שכירות | 2021-07-01 |
| מחיר למ״ר | 22 ₪ (פרסור) |
| מע״מ | בתוספת (לא כולל) |
| שטחים משותפים | 15% (פרסור מסחרי) |

שדות שעדיין דורשים שיפור מסלול OCR/Parser (לא מוסתרים בממשק): תאריך סיום, מדרגות מחיר מפורטות, ערבויות, אופציות — ממשיך בגל Parser נפרד.

## QA אוטומטי

| בדיקה | תוצאה |
|--------|--------|
| Vitest | **469** |
| Build | PASS |
| Playwright synthetic import | PASS (desktop) |
| Playwright workbench metrics | PASS (1920/1440/1366 + mobile) |
| Prefill catalog | `leaseImportCatalogPrefill.test.ts` |

## קבצים עיקריים

- `LeaseImportReviewWorkbench.tsx`, `LeaseImportSplitPane.tsx`, `LeaseImportInlineField.tsx`
- `leaseImportWorkbenchModel.ts`, `leaseImportCatalogPrefill.ts`
- `LeaseImportWorkbenchAnnexSection.tsx`, `LeaseImportWorkbenchExtendedSection.tsx`

## פרסום

- ענף: `feature/wave-10-import-review-workbench`
- PR: (לאחר push)
- יעד: `Nexestate/NexEstate-v2` → Vercel `nexestate_v2` → https://www.nexestate.co

## המשך (גלים 11–12)

עיצוב Bspace, דשבורד, נכסים/יחידות/שוכרים, חוזים וגרסאות, כספים, תחזוקה, פורטל שוכרים, Storage/גיבוי — ללא עצירה; חסמים: SQL רגיש, שינוי חוזים אמיתיים ב-QA, מיתוג.