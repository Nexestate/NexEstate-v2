import { cleanupOcrDisplayText } from './ocrTextCleanup';

type IndexationValue = {
  type?: string;
  frequency_months?: number | null;
  notes?: string;
  base_index?: string | null;
};

const TYPE_HE: Record<string, string> = {
  cpi: 'מדד המחירים לצרכן',
  fixed: 'ללא הצמדה (קבוע)',
  none: 'ללא הצמדה',
  other: 'הצמדה אחרת',
  unknown: 'טרם זוהה — נדרש אימות',
};

/** Business-facing indexation line — no JSON in the import UI. */
export function formatIndexationValueHe(value: IndexationValue | null | undefined): string {
  if (!value || typeof value !== 'object') return '';
  const typeLabel = TYPE_HE[value.type ?? 'unknown'] ?? 'טרם זוהה — נדרש אימות';
  const parts = [typeLabel];
  if (typeof value.frequency_months === 'number' && value.frequency_months > 0) {
    parts.push(`עדכון כל ${value.frequency_months} חודשים`);
  }
  if (value.base_index?.trim()) {
    parts.push(`מדד בסיס: ${value.base_index.trim()}`);
  }
  if (value.notes?.trim()) {
    const notes = cleanupOcrDisplayText(value.notes);
    if (notes) parts.push(`הערות: ${notes}`);
  }
  return parts.join(' · ');
}