export type LeaseDocumentClassification =
  | 'new_lease'
  | 'extension_addendum'
  | 'price_addendum'
  | 'term_addendum'
  | 'guarantee_addendum'
  | 'area_addendum'
  | 'unit_addendum'
  | 'payment_addendum'
  | 'early_termination'
  | 'cancellation'
  | 'other_attachment';

const RULES: Array<{ kind: LeaseDocumentClassification; patterns: RegExp[] }> = [
  { kind: 'extension_addendum', patterns: [/הארכת\s*שכירות/i, /נספח\s*הארכה/i, /הארכת\s*החוזה/i, /extension/i] },
  { kind: 'price_addendum', patterns: [/שינוי\s*דמי\s*שכירות/i, /עדכון\s*שכ"ד/i, /עדכון\s*דמי\s*שכירות/i, /price\s*change/i] },
  { kind: 'term_addendum', patterns: [/שינוי\s*תקופה/i, /תקופת\s*שכירות\s*חדשה/i] },
  { kind: 'guarantee_addendum', patterns: [/שינוי\s*ערבות/i, /עדכון\s*ערבות/i] },
  { kind: 'area_addendum', patterns: [/שינוי\s*שטח/i, /עדכון\s*יחידה/i, /שינוי\s*יחידה/i] },
  { kind: 'unit_addendum', patterns: [/החלפת\s*יחידה/i, /שינוי\s*מספר\s*יחידה/i] },
  { kind: 'payment_addendum', patterns: [/שינוי\s*תנאי\s*תשלום/i, /אופן\s*התשלום/i] },
  { kind: 'early_termination', patterns: [/סיום\s*מוקדם/i, /ביטול\s*הסכם/i] },
  { kind: 'cancellation', patterns: [/ביטול\s*חוזה/i, /cancellation/i] },
  { kind: 'new_lease', patterns: [/חוזה\s*שכירות/i, /הסכם\s*שכירות/i, /lease\s*agreement/i] },
];

export function classifyLeaseDocumentText(text: string, fileName = ''): LeaseDocumentClassification {
  const hay = `${fileName}\n${text}`.slice(0, 120_000);
  for (const rule of RULES) {
    if (rule.patterns.some((re) => re.test(hay))) return rule.kind;
  }
  if (/נספח|addendum|amendment/i.test(hay)) return 'other_attachment';
  return 'new_lease';
}

export function leaseDocumentClassificationLabelHe(kind: LeaseDocumentClassification): string {
  switch (kind) {
    case 'new_lease':
      return 'חוזה חדש';
    case 'extension_addendum':
      return 'נספח הארכה';
    case 'price_addendum':
      return 'נספח שינוי מחיר';
    case 'term_addendum':
      return 'נספח שינוי תקופה';
    case 'guarantee_addendum':
      return 'נספח שינוי ערבויות';
    case 'area_addendum':
      return 'נספח שינוי שטח';
    case 'unit_addendum':
      return 'נספח שינוי יחידה';
    case 'payment_addendum':
      return 'נספח שינוי תנאי תשלום';
    case 'early_termination':
      return 'נספח סיום מוקדם';
    case 'cancellation':
      return 'מסמך ביטול';
    case 'other_attachment':
      return 'מסמך נלווה אחר';
    default:
      return kind;
  }
}