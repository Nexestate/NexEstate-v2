import { isAiLeasePersistToDatabaseEnabled } from '../productCapabilities';
import type { LeaseImportOperationKind } from './leaseImportOperationKind';

export type LeaseImportSaveAction =
  | 'local_draft'
  | 'account_draft'
  | 'original_document'
  | 'new_lease'
  | 'update_lease'
  | 'tenant_replacement'
  | 'future_lease'
  | 'agreed_end';

export type LeaseImportSaveGateInput = {
  operationKind: LeaseImportOperationKind;
  storageStatus?: 'saved' | 'local_only' | 'failed' | 'pending' | null;
  storageMessageHe?: string | null;
  alreadySavedSignature?: boolean;
  hasApplyPlan: boolean;
  persistEnabled?: boolean;
};

export type LeaseImportSaveGate = {
  canSaveBusiness: boolean;
  canRetryDocument: boolean;
  businessAction: LeaseImportSaveAction;
  businessButtonHe: string;
  blockedReasonHe: string | null;
  nextActionHe: string | null;
  documentStatusHe: string;
  productionWriteHe: string;
};

const BUSINESS_BUTTON: Record<LeaseImportSaveAction, string> = {
  local_draft: 'שמירת טיוטה מקומית',
  account_draft: 'שמירת טיוטה בחשבון',
  original_document: 'שמירת המסמך המקורי',
  new_lease: 'יצירת חוזה עסקי חדש',
  update_lease: 'עדכון חוזה קיים',
  tenant_replacement: 'החלפת שוכר מתועדת',
  future_lease: 'תזמון חוזה עתידי',
  agreed_end: 'סיום מוסכם מתועד',
};

export function businessSaveAction(kind: LeaseImportOperationKind): LeaseImportSaveAction {
  if (kind === 'tenant_replacement' || kind === 'replace_lease') return 'tenant_replacement';
  if (kind === 'future_lease') return 'future_lease';
  if (kind === 'agreed_end') return 'agreed_end';
  if (
    kind === 'enrich_existing' ||
    kind === 'terms_change' ||
    kind === 'lease_extension' ||
    kind === 'import_annex' ||
    kind === 'attach_original_agreement'
  ) {
    return 'update_lease';
  }
  return 'new_lease';
}

export function isolatedSaveConflictHe(conflict: string | null | undefined): string {
  switch (conflict) {
    case 'approval_required':
      return 'השמירה דורשת אישור מפורש.';
    case 'occupied_unit_requires_replacement':
      return 'היחידה תפוסה. יש לבחור החלפת שוכר או חוזה עתידי ולא ליצור חוזה חדש על אותה יחידה.';
    case 'agreed_end_approval_required':
      return 'יש לאשר במפורש את מועד הסיום המוסכם של השכירות הקודמת.';
    case 'duplicate_lease':
      return 'כבר קיים חוזה תואם. לא נוצרה רשומה כפולה.';
    case 'tenant_identity_missing':
      return 'חסר שם שוכר לשמירה.';
    case 'unit_identity_missing':
      return 'חסרה יחידה לשמירה.';
    case 'competing_future_lease':
      return 'קיים חוזה עתידי מתחרה על אותה יחידה.';
    case 'future_start_required':
      return 'חוזה עתידי מחייב מועד תחולה עתידי. אין להפעיל חוזה רטרואקטיבי בלי החלטה ואישור מפורשים.';
    case 'previous_lease_changed':
      return 'החוזה הקודם השתנה מאז האישור. יש לבדוק מחדש לפני הפעלה.';
    case 'unit_property_mismatch':
      return 'היחידה אינה משויכת עוד לנכס שאושר.';
    case 'overlap_unapproved':
      return 'קיימת חפיפה לא מאושרת בין החוזים.';
    case 'units_unavailable':
      return 'לא כל היחידות בחוזה זמינות לפי התוכנית המאושרת.';
    case 'lease_missing':
      return 'לא נמצא חוזה לסיום מוסכם.';
    case 'existing_tenant_required':
      return 'עדכון חוזה קיים אינו יוצר שוכר חדש. יש לשייך את השוכר הקיים.';
    default:
      return conflict ? `השמירה נעצרה: ${conflict}` : 'השמירה נעצרה.';
  }
}

export function buildLeaseImportSaveGate(input: LeaseImportSaveGateInput): LeaseImportSaveGate {
  const persistEnabled = input.persistEnabled ?? isAiLeasePersistToDatabaseEnabled();
  const businessAction = businessSaveAction(input.operationKind);
  const documentStatusHe =
    input.storageStatus === 'saved'
      ? 'המסמך המקורי נשמר בחשבון.'
      : input.storageStatus === 'local_only'
        ? 'המסמך המקורי נשמר במכשיר זה בלבד.'
        : input.storageStatus === 'failed'
          ? (input.storageMessageHe ?? 'שמירת המסמך בשרת נכשלה.')
          : 'המסמך המקורי ממתין לשמירה.';

  if (!input.hasApplyPlan) {
    return {
      canSaveBusiness: false,
      canRetryDocument: input.storageStatus === 'failed',
      businessAction,
      businessButtonHe: BUSINESS_BUTTON[businessAction],
      blockedReasonHe: 'אין תוכנית שמירה. חזרו לשיוך ולבדיקת הנתונים.',
      nextActionHe: 'חזרו לשלב השיוך והשלימו נכס, יחידה ושוכר.',
      documentStatusHe,
      productionWriteHe: persistEnabled
        ? 'כתיבה עסקית לשרת מאופשרת רק אחרי אישור נפרד.'
        : 'כתיבה עסקית לפרודקשן כבויה עד אישור בעלים נפרד.',
    };
  }

  if (input.alreadySavedSignature) {
    return {
      canSaveBusiness: false,
      canRetryDocument: input.storageStatus === 'failed',
      businessAction,
      businessButtonHe: 'הפעולה כבר נשמרה — אין שינוי חדש',
      blockedReasonHe: 'אותה תוכנית כבר נשמרה בסביבה המבודדת.',
      nextActionHe: 'שנו נתון או בחירה כדי לשמור גרסה חדשה, או נסו שוב לשמור את המסמך.',
      documentStatusHe,
      productionWriteHe: persistEnabled
        ? 'כתיבה עסקית לשרת מאופשרת רק אחרי אישור נפרד.'
        : 'כתיבה עסקית לפרודקשן כבויה עד אישור בעלים נפרד.',
    };
  }

  return {
    canSaveBusiness: true,
    canRetryDocument: input.storageStatus === 'failed',
    businessAction,
    businessButtonHe: BUSINESS_BUTTON[businessAction],
    blockedReasonHe:
      input.storageStatus === 'failed'
        ? 'שמירת המסמך בשרת נכשלה. אפשר עדיין לשמור את הפעולה העסקית בסביבה המבודדת.'
        : null,
    nextActionHe:
      input.storageStatus === 'failed' ? 'נסו שוב לשמור את המסמך. אין לעקוף את הרשאות האחסון.' : null,
    documentStatusHe,
    productionWriteHe: persistEnabled
      ? 'כתיבה עסקית לשרת מאופשרת רק אחרי אישור נפרד.'
      : 'כתיבה עסקית לפרודקשן כבויה עד אישור בעלים נפרד.',
  };
}
