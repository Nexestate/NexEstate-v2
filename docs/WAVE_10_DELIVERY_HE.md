# גל 10 — דוח מסירה (20.12.2026)

## שורש הפער מקומי ↔ פרודקשן

טיוטות `localStorage` עם `extraction` ישן + המשך ייבוא לפי checksum בלי parse מחדש. פירוט: `PROD_VS_LOCAL_OCR_ROOT_CAUSE_HE.md`.

## מנגנון עדכון טיוטות

| דרישה | מימוש |
|--------|--------|
| עדכון חילוץ ישן | `applyPipelineVersionUpgrade` + `reparseQueueItemFromStoredText` |
| שמירת תיקונים ידניים | `mergeExtractionAfterReparse` + `manual_tenant_hint_keys` |
| לא לדרוס שיוך | `matchOverrides` / `wizardStep` לא נוגעים ב-upgrade |
| בלי לולאה | `pipelineUpgradeVersion` על פריט התור |
| OCR מחדש נפרד | כפתור «סריקה מחדש» vs «עיבוד מחדש מהטקסט» |

## ייבוא — שלבים 2–4

- **שלב 2:** כותרת קומפקטית + סיכום סריקה + `MatchPanel` בלבד.
- **שלב 3:** מסנני תצוגה, קבוצות מתקפלות, טבלת השוואה (מסמך / מערכת / מקור), PDF דביק, פעולות תחתית.
- **שלב 4:** סיכום אישור + סתירות + שמירה מבודדת.

## מדידות

- שלב 3 ברירת מחדל: פחות ~400 שורות DOM טופס רציף (הוחלף במסנן «דורש בדיקה» + קבוצות).
- צילומי before: לא נשמרו ב-repo; after — Preview PR / QA ידני.

## QA מקומי

- Vitest: 464 עברו.
- Build: PASS.
- Playwright: יש להריץ `e2e/wave-9-lease-nav-import.spec.ts` ב-CI.

## פרסום

- ענף: `feature/wave-10-parser-cache-ux` → PR **#195**.
- אחרי מיזוג: אמתו bundle ב-`https://www.nexestate.co` מול SHA ה-merge.

## P0 שלא נגעו

Storage, גיבוי מאומת, tenant RPC — ללא שינוי SQL/פרודקשן.