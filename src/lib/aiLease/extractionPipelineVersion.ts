import { reparseLeaseQueueItemFields } from './documentIntelligence';
import { measureLeaseTextSignals, textSuggestsParserGap } from './documentTextSignals';
import { mergeExtractionAfterReparse } from './extractionMerge';
import { extractionRichnessScore } from './extractionRichness';
import type { AiLeaseQueueItem } from './mockProcessingPipeline';
import type { AiLeaseExtraction } from './types';

/** Bump when parser/normalization logic changes; stale localStorage drafts re-parse from saved OCR text. */
export const LEASE_EXTRACTION_PIPELINE_VERSION = 12;

export function stampExtractionPipelineVersion(extraction: AiLeaseExtraction): AiLeaseExtraction {
  return {
    ...extraction,
    document_meta: {
      ...extraction.document_meta,
      extraction_pipeline_version: LEASE_EXTRACTION_PIPELINE_VERSION,
    },
  };
}

export function extractionPipelineVersionOf(extraction?: AiLeaseExtraction | null): number | undefined {
  return extraction?.document_meta?.extraction_pipeline_version;
}

export function queueItemNeedsPipelineReparse(item: AiLeaseQueueItem): boolean {
  if (item.status !== 'ready' && item.status !== 'duplicate_blocked') return false;
  const text = item.documentText?.trim();
  if (!text) return false;
  if (item.pipelineUpgradeVersion === LEASE_EXTRACTION_PIPELINE_VERSION) return false;
  return extractionPipelineVersionOf(item.extraction) !== LEASE_EXTRACTION_PIPELINE_VERSION;
}

export type ReparseFromTextResult = {
  item: AiLeaseQueueItem;
  upgraded: boolean;
  /** When true, parser-only refresh may not fix OCR errors — offer enhanced scan. */
  suggestOcrRescan?: boolean;
};

function runReparseOnItem(item: AiLeaseQueueItem, mode: 'pipeline_upgrade' | 'manual_reparse'): ReparseFromTextResult {
  const text = item.documentText!.trim();
  const previous = item.extraction;
  const { extraction: raw, quality } = reparseLeaseQueueItemFields({
    fileName: item.uploadFileName,
    text,
    pageCount: item.pageCount ?? item.extraction?.document_meta?.page_count ?? 1,
    storageStatus: item.storageStatus,
    queueStatus: item.status,
  });
  let extraction =
    previous && mode === 'pipeline_upgrade'
      ? stampExtractionPipelineVersion(mergeExtractionAfterReparse(previous, raw))
      : stampExtractionPipelineVersion(raw);
  if (previous && mode === 'pipeline_upgrade') {
    const prevScore = extractionRichnessScore(previous);
    const nextScore = extractionRichnessScore(extraction);
    if (nextScore < prevScore - 1) {
      return {
        item: {
          ...item,
          pipelineUpgradeVersion: LEASE_EXTRACTION_PIPELINE_VERSION,
          stageHe: 'שודרג מנוע הקריאה — נשמרו התוצאות הקודמות (העיבוד מחדש החליש את החילוץ)',
        },
        upgraded: false,
        suggestOcrRescan: true,
      };
    }
  }
  const signals = measureLeaseTextSignals(text);
  const parserGap = textSuggestsParserGap(signals);
  const suggestOcrRescan =
    !parserGap &&
    (quality.failureLayer === 'ocr' ||
      (quality.status === 'failed' && quality.failureLayer !== 'parser') ||
      (quality.status === 'insufficient' && (quality.pagesRead ?? 0) < 1 && signals.signalScore < 5));
  return {
    item: {
      ...item,
      extraction,
      pipelineReparsedAt: Date.now(),
      pipelineUpgradeVersion: LEASE_EXTRACTION_PIPELINE_VERSION,
      suggestOcrRescanAfterReparse: suggestOcrRescan || undefined,
      stageHe:
        mode === 'manual_reparse'
          ? 'נתוני החוזה עודכנו מהטקסט השמור'
          : 'נתוני החוזה רועננו לפי מנוע קריאה מעודכן (ללא סריקה מחדש)',
    },
    upgraded: true,
    suggestOcrRescan,
  };
}

export function applyPipelineVersionUpgrade(item: AiLeaseQueueItem): ReparseFromTextResult {
  if (!queueItemNeedsPipelineReparse(item)) return { item, upgraded: false };
  return runReparseOnItem(item, 'pipeline_upgrade');
}

/** Explicit re-parse from stored OCR text (not a new OCR run). Preserves user-edited fields. */
export function reparseQueueItemFromStoredText(item: AiLeaseQueueItem): ReparseFromTextResult {
  if (!item.documentText?.trim() || !item.extraction) return { item, upgraded: false };
  return runReparseOnItem(item, item.pipelineUpgradeVersion === LEASE_EXTRACTION_PIPELINE_VERSION ? 'manual_reparse' : 'pipeline_upgrade');
}