# גל 10ז — הבנת מסמכים בעברית (Parser-first)

## ממצא מרכזי (אחרי QA פרוד #203/#204)

כשהטקסט הגולמי קריא אך מזוהים ~4 שדות — **צוואר הבקבוק הוא חילוץ ומיפוי (Parser)**, לא בהכרח OCR נוסף.

## שכבות אבחון

| שכבה | קוד |
|------|-----|
| אותות בטקסט (חברה, שטח, גוש…) | `documentTextSignals.ts` |
| אבחון שכבות | `extractionDiagnostic.ts` |
| מבנה סעיפים בעברית | `hebrewLeaseSections.ts` |
| סקריפט מקומי | `scripts/lease-extraction-diagnostic.mts` + `LEASE_DIAG_TEXT` |

## שינויים עיקריים (pipeline v12)

- **צדדים:** `enrichTenantHint` לא ממלא «לבין» באיש קשר; בלוק «ובין» + `resolveTenantDisplayName`.
- **גוש:** בחירה לפי הקשר (לא התאמה ראשונה בלבד).
- **מע״מ:** זיהוי `מע"מ בתוספת` (סדר מילים הפוך).
- **סעיפים:** חילוץ משטחי משנה (שטח / כספים).
- **איחוד סריקות:** סיכום עסקי; לא סופרים שדות ריקים.
- **OCR מחדש:** לא מוצע כש-`textSuggestsParserGap`.
- **שלב 3:** חסימת «המשך לאישור» בשדות קריטיים חסרים.
- **PDF:** רקע לבן בזמן רינדור (פחות «מסך כהה»).

## מודול ייבוא

**לא מושלם.** Storage P0, אימות אמרטek×3 בפרוד אחרי v12, מטריצת דיוק.

## בדיקה מקומית (בלי Git)

```powershell
$env:LEASE_DIAG_TEXT = "$env:TEMP\lease-raw.txt"
npx vite-node scripts/lease-extraction-diagnostic.mts
```