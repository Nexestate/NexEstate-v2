import type { AiLeaseQueueItem } from './mockProcessingPipeline';
import { measurablePercent } from './extractProgress';

export type LeaseImportScanPhase =
  | 'waiting'
  | 'preparing'
  | 'saving_source'
  | 'reading_pages'
  | 'ocr_page'
  | 'parsing'
  | 'matching'
  | 'done'
  | 'failed'
  | 'stopped';

export type ScanPhasePresentation = {
  phase: LeaseImportScanPhase;
  labelHe: string;
  detailHe: string | null;
  percent: number | null;
  indeterminate: boolean;
};

function stageToPhase(item: AiLeaseQueueItem): LeaseImportScanPhase {
  if (item.status === 'queued') {
    if (item.stageHe === 'הסריקה נעצרה' || item.stageHe === 'הקריאה בוטלה') return 'stopped';
    return 'waiting';
  }
  if (item.status === 'error') return 'failed';
  if (item.status === 'ready') return 'done';
  if (item.status !== 'processing') return 'waiting';
  const stage = item.stageHe ?? '';
  if (/שומר|אחסון|נשמר/.test(stage)) return 'saving_source';
  if (/מחפש התאמות|התאמות/.test(stage)) return 'matching';
  if (/מזהה|מנתח|פרטי ההסכם/.test(stage)) return 'parsing';
  if (/קורא עמוד|OCR|ocr/i.test(stage) || (item.currentPage && /קורא/.test(stage))) return 'ocr_page';
  if (/קורא טקסט|עמוד/.test(stage)) return 'reading_pages';
  if (/מכין|פותח/.test(stage)) return 'preparing';
  return 'preparing';
}

export function presentScanPhase(item: AiLeaseQueueItem): ScanPhasePresentation {
  const phase = stageToPhase(item);
  const pageCount = item.pageCount ?? item.extraction?.document_meta.page_count ?? null;
  const current = item.currentPage ?? null;

  switch (phase) {
    case 'waiting':
      return { phase, labelHe: 'ממתין לסריקה', detailHe: null, percent: null, indeterminate: false };
    case 'stopped':
      return { phase, labelHe: 'הסריקה הופסקה', detailHe: item.stageHe ?? null, percent: null, indeterminate: false };
    case 'failed':
      return { phase, labelHe: 'הסריקה נכשלה', detailHe: item.errorMessage ?? null, percent: null, indeterminate: false };
    case 'done':
      return { phase, labelHe: 'הסריקה הושלמה', detailHe: null, percent: 100, indeterminate: false };
    case 'saving_source':
      return {
        phase,
        labelHe: 'שומר עותק של המסמך',
        detailHe: 'כשל שמירה בשרת אינו עוצר את קריאת הטקסט',
        percent: item.progressPercent ?? 15,
        indeterminate: item.progressPercent == null,
      };
    case 'reading_pages':
      return {
        phase,
        labelHe: 'קורא טקסט מהעמודים',
        detailHe:
          current && pageCount
            ? `${current} מתוך ${pageCount} עמודים נסרקו בטקסט מובנה`
            : pageCount
              ? `${pageCount} עמודים`
              : null,
        percent:
          current && pageCount
            ? measurablePercent(current, pageCount, 12, 28)
            : (item.progressPercent ?? null),
        indeterminate: item.progressPercent == null && !(current && pageCount),
      };
    case 'ocr_page': {
      const completed = item.ocrPagesCompleted ?? (current ? Math.max(0, current - 1) : 0);
      return {
        phase,
        labelHe: current && pageCount ? `קורא עמוד ${current} מתוך ${pageCount}` : 'קורא סריקה (OCR)',
        detailHe: pageCount ? `הושלמו ${completed} מתוך ${pageCount} עמודים` : null,
        percent: item.progressPercent ?? null,
        indeterminate: item.progressPercent == null,
      };
    }
    case 'parsing':
      return { phase, labelHe: 'מנתח את הנתונים מהמסמך', detailHe: null, percent: item.progressPercent ?? 88, indeterminate: false };
    case 'matching':
      return { phase, labelHe: 'מחפש התאמות במערכת', detailHe: null, percent: item.progressPercent ?? 95, indeterminate: false };
    default:
      return {
        phase,
        labelHe: 'מכין את המסמך',
        detailHe: null,
        percent: item.progressPercent ?? null,
        indeterminate: item.progressPercent == null,
      };
  }
}

export function scanBlocksReview(item: AiLeaseQueueItem): boolean {
  return item.status === 'processing';
}