# WP-AI-LEASE — פיילוט סינתטי (שלב 0)

**מטרה:** לאמת סכמת חילוץ, טעינת fixtures ו־reconciliation בצד הלקוח **ללא** חוזים אמיתיים, **ללא** קריאות ספק AI בענן, **ללא** שינוי DB בפרודקשן.

## מה נכלל
| נתיב | תיאור |
|------|--------|
| `fixtures/ai-lease/synthetic/*.extracted.json` | 3 חוזים סינתטיים (עברית/אנגלית, PII פיקטיבי) + קבצי `.stand-in.txt` |
| `docs/ai-lease/extraction-schema.json` | JSON Schema לשדות עם `source_page` + `confidence` |
| `src/lib/aiLease/` | TypeScript טהור: `loadSyntheticFixture`, `validateAiLeaseExtraction`, `reconcileDiff`, `detectPossibleDuplicateTenants` (stub) |

## כללי בטיחות (מיושמים בקוד)
- אין מילוי אוטומטי לשדות חסרים בחילוץ (`null` / היעדר שדה — לא מוצע לעדכון).
- `reconcileDiff` **לא** מגדיר `humanApprove: true` ולא מדרוס lease קיים.
- שדות מע״מ/שכירות מסומנים `applyBlocked` (היסטוריית VAT/שכירות).
- זיהוי שוכר כפול — stub בלבד, תמיד `requiresManualReview: true`.

## שימוש מהיר (בדיקות / פיתוח)
```ts
import { loadSyntheticFixture, reconcileDiff } from '@/lib/aiLease';

const extracted = loadSyntheticFixture('synthetic-lease-office-tlv-001');
const diff = reconcileDiff(
  { id: 'local-demo', start_date: '2025-01-01', monthly_rent: 1 },
  extracted,
);
```

## מחוץ לטווח שלב 0
- העלאת PDF/DOCX אמיתיים ל־GitHub או Storage
- אינטגרציית OCR/LLM
- כתיבה ל־`leases` בפרודקשן
- שינוי רשומות finance ledger היסטוריות

## בדיקות
`npm test` — כולל `src/lib/aiLease/aiLease.test.ts`.