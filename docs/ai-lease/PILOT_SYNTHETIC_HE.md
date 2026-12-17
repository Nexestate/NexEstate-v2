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

## שלב 1 (בפיתוח)
| נתיב | תיאור |
|------|--------|
| `/broker/lease-import` | מסך העלאה מרובה, תור עיבוד mock, השוואה מסמך↔שדות, התאמה לנכס/יחידה/שוכר/חוזה (קטלוג דמו) |
| `src/components/aiLease/` | RTL כהה: אישור/דחייה לפי שדה, מקור עמוד, ביטחון, כפילויות, גרסאות/נספחים (מטא מקומי) |
| `VITE_ENABLE_AI_LEASE_IMPORT` / `import.meta.env.DEV` | דגל גישה (פיילוט ללא prod writes) |

## מחוץ לטווח שלב 0–1
- העלאת PDF/DOCX אמיתיים ל־GitHub או Storage
- אינטגרציית OCR/LLM
- כתיבה ל־`leases` בפרודקשן
- שינוי רשומות finance ledger היסטוריות

## בדיקות
`npm test` — `src/lib/aiLease/aiLease.test.ts` + `mockProcessingPipeline.test.ts`.