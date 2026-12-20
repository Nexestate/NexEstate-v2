import type { AiLeaseExtraction } from './types';

export type ExtractionReadStatus =
  | 'success'
  | 'partial'
  | 'insufficient'
  | 'failed'
  | 'cancelled'
  | 'manual';

export type ExtractionQualityGroup =
  | 'tenant'
  | 'landlord'
  | 'property'
  | 'dates'
  | 'finance'
  | 'contact'
  | 'guarantees';

const GROUP_LABELS: Record<ExtractionQualityGroup, string> = {
  tenant: 'פרטי שוכר',
  landlord: 'פרטי משכיר',
  property: 'נכס ויחידה',
  dates: 'תקופות',
  finance: 'כספים',
  contact: 'פרטי קשר',
  guarantees: 'ערבויות וביטוח',
};

export type ExtractionQualityReport = {
  status: ExtractionReadStatus;
  titleHe: string;
  messageHe: string;
  pagesRead: number;
  detectedGroups: ExtractionQualityGroup[];
  missingGroups: ExtractionQualityGroup[];
  needsReviewFields: string[];
  storageStatusHint: 'unknown' | 'saved' | 'local_only' | 'failed' | 'unsaved';
  failureLayer: 'ocr' | 'parser' | 'unknown' | null;
};

export const INSUFFICIENT_EXTRACTION_MESSAGE_HE =
  'לא הצלחנו לזהות מספיק פרטים במסמך. ניתן לנסות סריקה משופרת, להעלות קובץ PDF מקורי או להמשיך בהשלמת הנתונים באופן ידני.';

function groupPresent(extraction: AiLeaseExtraction, group: ExtractionQualityGroup): boolean {
  const h = extraction.tenant_hint;
  const f = extraction.fields;
  switch (group) {
    case 'tenant':
      return Boolean(h.display_name && h.display_name !== 'לא זוהה שם שוכר');
    case 'landlord':
      return Boolean(f.landlord_name?.value);
    case 'property':
      return Boolean(f.property_address?.value || f.unit_number?.value);
    case 'dates':
      return Boolean(f.start_date?.value || f.end_date?.value);
    case 'finance':
      return Boolean(
        f.monthly_rent?.value != null ||
          f.rent_per_sqm?.value != null ||
          f.annual_rent?.value != null ||
          (typeof f.rent_schedule?.value === 'string' && f.rent_schedule.value.length > 8),
      );
    case 'contact':
      return Boolean(h.phone || h.email || h.company_number || h.id_number);
    case 'guarantees':
      return Boolean(f.deposit?.value != null || f.guarantee_amount?.value != null);
    default:
      return false;
  }
}

export function assessExtractionQuality(input: {
  extraction?: AiLeaseExtraction | null;
  pageCount?: number | null;
  queueStatus?: string;
  stageHe?: string;
  storageStatus?: 'saved' | 'local_only' | 'failed';
  errorMessage?: string;
  documentText?: string | null;
}): ExtractionQualityReport {
  const pagesRead = Math.max(0, input.pageCount ?? input.extraction?.document_meta.page_count ?? 0);
  const allGroups: ExtractionQualityGroup[] = [
    'tenant',
    'landlord',
    'property',
    'dates',
    'finance',
    'contact',
    'guarantees',
  ];

  if (input.stageHe === 'הקריאה בוטלה' || input.stageHe === 'הסריקה נעצרה') {
    return {
      status: 'cancelled',
      titleHe: 'הסריקה נעצרה',
      messageHe: 'הסריקה נעצרה. הקובץ נשמר. אפשר לנסות שוב או להמשיך ידנית.',
      pagesRead,
      detectedGroups: [],
      missingGroups: allGroups,
      needsReviewFields: [],
      storageStatusHint: input.storageStatus ?? 'unsaved',
      failureLayer: null,
    };
  }

  if (input.queueStatus === 'error' || input.errorMessage) {
    return {
      status: 'failed',
      titleHe: 'הקריאה נכשלה',
      messageHe: input.errorMessage || 'לא ניתן לקרוא את המסמך. אפשר לנסות שוב או להמשיך ידנית.',
      pagesRead,
      detectedGroups: [],
      missingGroups: allGroups,
      needsReviewFields: [],
      storageStatusHint: input.storageStatus ?? 'unsaved',
      failureLayer: 'ocr',
    };
  }

  if (input.stageHe?.includes('ידני')) {
    return {
      status: 'manual',
      titleHe: 'המשך ידני',
      messageHe: 'המערכת לא השלימה קריאה אוטומטית. מלאו רק פרטים שמופיעים במסמך.',
      pagesRead,
      detectedGroups: [],
      missingGroups: allGroups,
      needsReviewFields: [],
      storageStatusHint: input.storageStatus ?? 'local_only',
      failureLayer: null,
    };
  }

  const extraction = input.extraction;
  if (!extraction) {
    return {
      status: 'insufficient',
      titleHe: 'לא הצלחנו לזהות את פרטי ההסכם',
      messageHe: INSUFFICIENT_EXTRACTION_MESSAGE_HE,
      pagesRead,
      detectedGroups: [],
      missingGroups: allGroups,
      needsReviewFields: [],
      storageStatusHint: input.storageStatus ?? 'unsaved',
      failureLayer: readableDocumentText(input.documentText) ? 'parser' : 'ocr',
    };
  }

  const detectedGroups = allGroups.filter((g) => groupPresent(extraction, g));
  const missingGroups = allGroups.filter((g) => !detectedGroups.includes(g));
  const needsReviewFields = Object.entries(extraction.fields)
    .filter(([, node]) => node && node.confidence != null && node.confidence < 0.55)
    .map(([key]) => key)
    .slice(0, 12);

  const hasFinance = detectedGroups.includes('finance');
  const hasTenant = detectedGroups.includes('tenant');
  const hasDates = detectedGroups.includes('dates');
  const coreOk = hasTenant && hasDates && hasFinance;
  const status: ExtractionReadStatus = coreOk
    ? missingGroups.length <= 2
      ? 'success'
      : 'partial'
    : detectedGroups.length >= 3
      ? 'partial'
      : 'insufficient';

  let messageHe = '';
  if (status === 'success') {
    messageHe = 'הקריאה הושלמה. בדקו שדות עם ודאות נמוכה לפני אישור.';
  } else if (status === 'partial') {
    messageHe =
      'הקריאה הושלמה חלקית. חסרות קבוצות מידע — ניתן לנסות קריאה חוזרת או להשלים ידנית.';
  } else if (readableDocumentText(input.documentText)) {
    messageHe =
      'הטקסט במסמך נקרא, אבל לא הצלחנו לחלץ ממנו את פרטי ההסכם. אפשר להציג את הטקסט שזוהה ולהשלים את הנתונים ידנית.';
  } else {
    messageHe = INSUFFICIENT_EXTRACTION_MESSAGE_HE;
  }

  return {
    status,
    titleHe:
      status === 'success'
        ? 'סריקת המסמך הסתיימה'
        : status === 'partial'
          ? 'סריקה חלקית'
          : 'לא הצלחנו לזהות את פרטי ההסכם',
    messageHe,
    pagesRead,
    detectedGroups,
    missingGroups,
    needsReviewFields,
    storageStatusHint: input.storageStatus ?? 'unknown',
    failureLayer:
      status === 'insufficient'
        ? readableDocumentText(input.documentText)
          ? 'parser'
          : 'ocr'
        : status === 'partial'
          ? 'parser'
          : null,
  };
}

export function readableDocumentText(text?: string | null): boolean {
  const compact = (text ?? '')
    .replace(/--- עמוד \d+ ---/g, '')
    .replace(/\[עמוד תשריט[^\]]*\]/g, '')
    .replace(/\s+/g, '');
  const hebrew = (compact.match(/[\u0590-\u05FF]/g) ?? []).length;
  return compact.length >= 80 && hebrew >= 24;
}

export function extractionGroupLabelHe(group: ExtractionQualityGroup): string {
  return GROUP_LABELS[group];
}