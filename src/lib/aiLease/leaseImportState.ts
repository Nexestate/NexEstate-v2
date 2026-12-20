import {
  assessExtractionQuality,
  readableDocumentText,
  type ExtractionReadStatus,
} from './extractionQuality';
import type { AiLeaseQueueItem } from './mockProcessingPipeline';
import { scanBlocksReview } from './leaseImportScanPhase';

export type LeaseImportDisplayState =
  | 'new_document'
  | 'waiting_scan'
  | 'scanning'
  | 'scan_stopped'
  | 'scan_failed'
  | 'partial_details'
  | 'insufficient_details'
  | 'waiting_user_review'
  | 'source_save_failed'
  | 'source_local_only'
  | 'source_saved_verified'
  | 'waiting_approval'
  | 'import_complete';

export type LeaseImportReconcile = {
  displayState: LeaseImportDisplayState;
  labelHe: string;
  secondaryHe: string | null;
  qualityStatus: ExtractionReadStatus | null;
  fileMissing: boolean;
  canReview: boolean;
  canApprove: boolean;
  maxStep: 1 | 2 | 3 | 4;
  resumeStep: 1 | 2 | 3 | 4;
  recoveryHe: string | null;
};

const LABELS: Record<LeaseImportDisplayState, string> = {
  new_document: 'מסמך חדש',
  waiting_scan: 'ממתין לסריקה',
  scanning: 'סריקה בתהליך',
  scan_stopped: 'סריקה הופסקה',
  scan_failed: 'לא הצלחנו לקרוא את המסמך במלואו',
  partial_details: 'זוהו פרטים חלקיים',
  insufficient_details: 'לא זוהו מספיק פרטים',
  waiting_user_review: 'ממתין לבדיקת המשתמש',
  source_save_failed: 'לא הצלחנו לשמור את המסמך בשרת',
  source_local_only: 'מקור זמין במכשיר בלבד',
  source_saved_verified: 'מקור נשמר ואומת בשרת',
  waiting_approval: 'ממתין לאישור',
  import_complete: 'ייבוא הושלם',
};

export function leaseImportDisplayLabelHe(state: LeaseImportDisplayState): string {
  return LABELS[state];
}

function scanStopped(item: AiLeaseQueueItem): boolean {
  return item.stageHe === 'הקריאה בוטלה' || item.stageHe === 'הסריקה נעצרה';
}

function manualContinue(item: AiLeaseQueueItem): boolean {
  return Boolean(item.stageHe?.includes('ידני'));
}

export function qualityForItem(item: AiLeaseQueueItem) {
  return assessExtractionQuality({
    extraction: item.extraction,
    pageCount: item.pageCount,
    queueStatus: item.status,
    stageHe: item.stageHe,
    storageStatus: item.storageStatus,
    errorMessage: item.errorMessage,
    documentText: item.documentText,
  });
}

export function hasUsableReviewData(item: AiLeaseQueueItem, qualityStatus?: ExtractionReadStatus | null): boolean {
  if (!item.extraction) return false;
  if (manualContinue(item)) return true;
  const quality = qualityForItem(item);
  const status = qualityStatus ?? quality.status;
  if (status === 'success' || status === 'partial' || status === 'manual') return true;
  if (
    status === 'insufficient' &&
    readableDocumentText(item.documentText) &&
    (quality.detectedGroups.length >= 3 || quality.failureLayer === 'parser')
  ) {
    return true;
  }
  return false;
}

export function reconcileLeaseImportItem(
  item: AiLeaseQueueItem | null | undefined,
  options?: {
    fileAvailable?: boolean;
    wizardStep?: number;
    importComplete?: boolean;
  },
): LeaseImportReconcile {
  if (!item) {
    return {
      displayState: 'new_document',
      labelHe: LABELS.new_document,
      secondaryHe: null,
      qualityStatus: null,
      fileMissing: false,
      canReview: false,
      canApprove: false,
      maxStep: 1,
      resumeStep: 1,
      recoveryHe: null,
    };
  }

  const fileMissing = options?.fileAvailable === false;
  const quality = qualityForItem(item);
  const reviewable = !scanBlocksReview(item) && hasUsableReviewData(item, quality.status);
  const wizardStep = options?.wizardStep ?? item.wizardStep ?? 1;

  let displayState: LeaseImportDisplayState = 'waiting_scan';
  if (options?.importComplete) displayState = 'import_complete';
  else if (item.status === 'processing') displayState = 'scanning';
  else if (item.status === 'error') displayState = 'scan_failed';
  else if (item.status === 'queued' && scanStopped(item)) displayState = 'scan_stopped';
  else if (item.status === 'queued' || item.status === 'duplicate_blocked') displayState = 'waiting_scan';
  else if (item.status === 'ready' && quality.status === 'insufficient') displayState = 'insufficient_details';
  else if (item.status === 'ready' && quality.status === 'partial') displayState = 'partial_details';
  else if (item.status === 'ready' && wizardStep >= 4 && reviewable) displayState = 'waiting_approval';
  else if (item.status === 'ready' && reviewable) displayState = 'waiting_user_review';
  else if (item.status === 'ready') displayState = 'insufficient_details';

  let secondaryHe: string | null = null;
  if (item.storageStatus === 'failed') secondaryHe = LABELS.source_save_failed;
  else if (item.storageStatus === 'saved') secondaryHe = LABELS.source_saved_verified;
  else if (item.storageStatus === 'local_only') secondaryHe = LABELS.source_local_only;
  if (fileMissing) secondaryHe = 'הקובץ המקורי אינו זמין. אפשר לצרף אותו מחדש לאותה טיוטה.';

  const canReview = reviewable && !fileMissing;
  const canApprove = canReview && item.storageStatus !== 'failed';
  let maxStep: 1 | 2 | 3 | 4 = 2;
  if (item.status === 'ready' && reviewable) {
    maxStep = wizardStep >= 3 || item.reviewReached ? 4 : 3;
  }
  if (item.status !== 'ready' && item.status !== 'processing' && item.status !== 'queued' && item.status !== 'error') {
    maxStep = 1;
  }
  if (!reviewable) maxStep = item.status === 'duplicate_blocked' ? 1 : 2;

  let resumeStep: 1 | 2 | 3 | 4 = 1;
  if (item.status === 'queued' || item.status === 'processing' || item.status === 'error' || !reviewable) {
    resumeStep = 2;
  } else if (wizardStep >= 4 && canReview) {
    resumeStep = 4;
  } else if (wizardStep >= 3 && canReview) {
    resumeStep = 3;
  } else {
    resumeStep = 2;
  }
  if (fileMissing) resumeStep = Math.min(resumeStep, 2) as 1 | 2 | 3 | 4;

  let recoveryHe: string | null = null;
  if (fileMissing) {
    recoveryHe = 'הקובץ המקורי אינו זמין בטיוטה. צרפו את אותו מסמך מחדש כדי להמשיך, בלי למחוק את העבודה שכבר נשמרה.';
  } else if (item.status === 'error') {
    recoveryHe =
      item.errorMessage && /[\u0590-\u05FF]/.test(item.errorMessage)
        ? item.errorMessage
        : 'לא הצלחנו לקרוא את המסמך במלואו. אפשר לנסות שוב, לסרוק מחדש או להמשיך ידנית.';
  } else if (scanStopped(item) && item.status === 'queued') {
    recoveryHe = 'הסריקה הופסקה. אפשר לנסות שוב או להמשיך ידנית.';
  } else if (item.status === 'ready' && !reviewable) {
    recoveryHe =
      'לא הצלחנו לזהות מספיק פרטים במסמך. ניתן לנסות סריקה משופרת, להעלות קובץ PDF מקורי או להמשיך בהשלמת הנתונים באופן ידני.';
  } else if (item.storageStatus === 'failed') {
    recoveryHe = 'שמירת המסמך המקורי נכשלה. אפשר לנסות לשמור שוב בלי לסרוק מחדש.';
  }

  return {
    displayState,
    labelHe: LABELS[displayState],
    secondaryHe,
    qualityStatus: quality.status,
    fileMissing,
    canReview,
    canApprove,
    maxStep,
    resumeStep,
    recoveryHe,
  };
}

export function canEnterImportStep(
  target: number,
  reconcile: LeaseImportReconcile,
): { ok: boolean; reasonHe: string | null } {
  if (target <= 1) return { ok: true, reasonHe: null };
  if (target <= reconcile.maxStep) return { ok: true, reasonHe: null };
  if (reconcile.fileMissing) {
    return { ok: false, reasonHe: 'אי אפשר להמשיך בלי הקובץ המקורי. צרפו אותו מחדש לאותה טיוטה.' };
  }
  if (!reconcile.canReview && target >= 3) {
    return {
      ok: false,
      reasonHe:
        'אין עדיין נתונים תקינים לבדיקה. השלימו סריקה, נסו סריקה משופרת או המשיכו ידנית לפני המעבר לשלב הבא.',
    };
  }
  return { ok: false, reasonHe: 'אי אפשר לעבור לשלב זה לפני השלמת השלב הקודם.' };
}

export function findImportDuplicate(
  existing: AiLeaseQueueItem[],
  input: { contentHash?: string; fixtureId?: string | null; fileSize?: number; fileName?: string },
): AiLeaseQueueItem | undefined {
  return existing.find((item) => {
    if (item.status === 'duplicate_blocked') return false;
    if (input.contentHash && item.contentHash && item.contentHash === input.contentHash) return true;
    if (input.fixtureId) {
      const other = item.extraction?.fixture_id;
      if (other && other === input.fixtureId) return true;
    }
    if (
      !item.contentHash &&
      input.fileSize != null &&
      item.fileSize === input.fileSize &&
      input.fileName &&
      item.uploadFileName.trim().toLowerCase() === input.fileName.trim().toLowerCase()
    ) {
      return true;
    }
    return false;
  });
}
