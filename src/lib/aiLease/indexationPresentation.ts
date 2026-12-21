import { cleanupOcrDisplayText, displayTextLooksGarbled } from './ocrTextCleanup';

export const INDEXATION_NEEDS_REVIEW_HE = 'תנאי ההצמדה דורשים בדיקה';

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
    if (displayTextLooksGarbled(notes)) return INDEXATION_NEEDS_REVIEW_HE;
    // A lead-in ("כדלקמן:") or a two-word fragment says nothing on its own; the clause is in the source.
    const informative = notes.split(/\s+/).length >= 3 && !/[:：]\s*$/.test(notes);
    if (informative) parts.push(`הערות: ${notes}`);
  }
  return parts.join(' · ');
}