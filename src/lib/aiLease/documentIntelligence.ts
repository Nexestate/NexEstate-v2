import { assessExtractionQuality, type ExtractionQualityReport } from './extractionQuality';
import { stampExtractionPipelineVersion } from './extractionPipelineVersion';
import { understandLeaseDocument } from './documentUnderstanding/registry';
import { normalizeLeaseText } from './leaseTextNormalize';
import type { AiLeaseQueueItem } from './mockProcessingPipeline';
import type { AiLeaseExtraction } from './types';
import { validateAiLeaseExtraction, type AiLeaseValidationResult } from './validateExtraction';

export type DocumentIntelligenceResult = {
  extraction: AiLeaseExtraction;
  validation: AiLeaseValidationResult;
  quality: ExtractionQualityReport;
};

/** Single entry for OCR text → structured lease fields (browser and local scripts). */
export function runLeaseDocumentIntelligence(input: {
  fileName: string;
  text: string;
  pageCount: number;
  storageStatus?: 'saved' | 'local_only' | 'failed';
  queueStatus?: string;
}): DocumentIntelligenceResult {
  const normalized = normalizeLeaseText(input.text);
  const extraction = understandLeaseDocument({
    fileName: input.fileName,
    text: normalized,
    pageCount: input.pageCount,
  }).extraction;
  const validation = validateAiLeaseExtraction(extraction);
  const data = validation.ok ? validation.data : extraction;
  const quality = assessExtractionQuality({
    extraction: data,
    pageCount: input.pageCount,
    queueStatus: input.queueStatus ?? 'ready',
    storageStatus: input.storageStatus,
    documentText: normalized,
  });
  return { extraction: stampExtractionPipelineVersion(data), validation, quality };
}

export function reparseLeaseQueueItemFields(input: {
  fileName: string;
  text: string;
  pageCount: number;
  storageStatus?: AiLeaseQueueItem['storageStatus'];
  queueStatus?: string;
}): DocumentIntelligenceResult {
  return runLeaseDocumentIntelligence(input);
}